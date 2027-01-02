// Release ZIPs include an unmodified x64 Windows runtime and its license.
// Keep local, offline builds possible without downloading a Windows binary.
import {cp,mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const runtime='node-v24.24.0-win-x64';
const digest='97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc';

async function bundleWindows(folder){
  const zip=join(folder,'windows.zip');
  if(process.env.DUEL_NODE_ZIP)await cp(process.env.DUEL_NODE_ZIP,zip);
  else execFileSync('curl',['--fail','--silent','--show-error','--retry','3','--max-time','180',
    '-o',zip,'https://nodejs.org/dist/v24.24.0/'+runtime+'.zip']);
  // SHA-256 from the official Node release SHASUMS256.txt. Do not extract
  // or publish an archive if the release contents have changed.
  if(createHash('sha256').update(await readFile(zip)).digest('hex')!==digest)throw Error('Unexpected Windows runtime checksum.');
  const files=['node.exe','LICENSE'].map(file=>runtime+'/'+file);
  await mkdir(join(folder,'runtime'));
  if(process.platform==='win32'){
    execFileSync('tar.exe',['-xf','windows.zip','-C','runtime','--strip-components','1',...files],{cwd:folder});
  }else execFileSync('unzip',['-jq','windows.zip',...files,'-d','runtime'],{cwd:folder});
  await rm(zip);
}

export async function buildHostKit(){
  const folder=await mkdtemp('.lan-build-');
  const windows=process.argv.includes('--windows')||process.env.GITHUB_ACTIONS==='true';
  try{
    await cp('dist',join(folder,'dist'),{recursive:true});
    await cp('scripts/local-host.mjs',join(folder,'local-host.mjs'));
    await cp('node_modules/qrcode-generator/dist/qrcode.mjs',join(folder,'qr.mjs'));
    const cmd=await readFile('scripts/start-duel-atlas.cmd','utf8');
    await writeFile(join(folder,'Start Duel Atlas.cmd'),cmd.replace(/\r?\n/g,'\r\n'));
    if(windows)await bundleWindows(folder);
    await writeFile(join(folder,'README.txt'),`DUEL ATLAS  /  Home Wi-Fi

1. Connect both players to the same private home Wi-Fi.
2. On the PC, extract the entire ZIP. Keep all files together.
   Windows x64: open Start Duel Atlas.cmd. ${windows?'Node.js is included.':'Install Node.js 22+ first.'}
   Mac, Linux or another CPU: install Node.js 22+ and run node local-host.mjs.
3. Keep the launcher window open. If prompted, allow Node on private networks only.
   If no browser opens, use the PC address shown in that window.
4. Choose Host duel. Scan the QR with a phone camera and tap Join room.
   Or type the displayed Wi-Fi address into the other browser, open
   Multiplayer > Join duel and enter the six digits. Use the local game
   on both devices. The public website cannot look up your home room.
5. Pick the same format, choose decks and both tap Ready to duel.

If the phone cannot open the link, check that it is on home Wi-Fi.
Avoid guest Wi-Fi. If several addresses appear, try another in the room.
If port 4173 is busy, close the previous launcher and start again.
A VPN or private-network firewall policy may prevent local connections.

Press Ctrl+C in the launcher to stop. No background service is installed.
This is an HTTP server on all IPv4 interfaces. Use trusted networks only.
Do not expose it to the internet. The host browser holds both decks.
Decks saved on another site can be moved with Export and Import.
The game uses the bundled card pack. Online artwork is optional.

${windows?'Node.js license and notices are in runtime/LICENSE.\n':''}QR Code Generator for JavaScript
Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`);
    const archive='Duel-Atlas-LAN.zip';
    if(process.platform==='win32'){
      execFileSync('powershell.exe',['-NoProfile','-Command','Compress-Archive -Path * -DestinationPath '+archive],{cwd:folder});
    }else execFileSync('zip',['-qr',archive,'.'],{cwd:folder});
    await rename(join(folder,archive),join('dist',archive));
    console.log('Created',archive,windows?'with Windows x64 runtime':'for installed Node.js.');
  }finally{await rm(folder,{recursive:true,force:true});}
}
