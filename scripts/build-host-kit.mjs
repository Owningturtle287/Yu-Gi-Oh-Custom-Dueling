// Produce the optional download alongside the static site. Only the host
// script, the built game and launch instructions go in the archive.
import {cp,mkdtemp,rename,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

export async function buildHostKit(){
  const folder=await mkdtemp('.lan-build-');
  try{
    await cp('dist',join(folder,'dist'),{recursive:true});
    await cp('scripts/local-host.mjs',join(folder,'local-host.mjs'));
    await writeFile(join(folder,'Start Duel Atlas.cmd'),'@echo off\r\ncd /d "%~dp0"\r\nnode local-host.mjs\r\npause\r\n');
    await writeFile(join(folder,'README.txt'),`DUEL ATLAS  /  Local multiplayer

Use a trusted home network with Node.js 22 or newer on one device.
Extract this entire folder. Keep dist next to local-host.mjs.
On Windows open Start Duel Atlas.cmd. In a terminal use node local-host.mjs.
Allow access on your private network only. Keep the launcher running.

Open the printed Wi-Fi address in both browsers. Either player can host.
Select the same format, choose Host duel and enter the six digits under
Join duel on the other device. Choose decks, then both select Ready.

The local server uses HTTP on port 4173 and listens on all IPv4 interfaces.
Play with friends only. Anyone on the network can reach the game.
Do not expose the port to the internet. Use Ctrl+C to stop hosting.
The host browser runs the rules and holds both decks. Keep both tabs open.
Decks saved on another site can be moved with Export and Import.
The game uses the bundled card pack. Online artwork is optional.
`);
    const archive='Duel-Atlas-LAN.zip';
    if(process.platform==='win32'){
      execFileSync('powershell.exe',['-NoProfile','-Command','Compress-Archive -Path * -DestinationPath '+archive],{cwd:folder});
    }else execFileSync('zip',['-qr',archive,'dist','local-host.mjs','Start Duel Atlas.cmd','README.txt'],{cwd:folder});
    await rename(join(folder,archive),join('dist',archive));
  }finally{await rm(folder,{recursive:true,force:true});}
}
