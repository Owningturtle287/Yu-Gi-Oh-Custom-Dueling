/* App shell updates with each release; card images persist independently. */
const PREFIX = 'duel-atlas:' + self.registration.scope;
const SHELL_CACHE = PREFIX + ':shell-v0.9.1-19da06fc0dabd145';
const IMAGE_CACHE = PREFIX + ':images-v1';
const SHELL = ["./","./vendor/ocgcore/verified.js","./index.html","./manifest.webmanifest","./arena.css","./battle.css","./duel.css","./effects.css","./interface.css","./light.css","./menus.css","./styles.css","./theme.css","./workshop.css","./src/app.js","./src/card-details.js","./src/card-filters.js","./src/cards.js","./src/core.js","./src/deck-view.js","./src/display.js","./src/era.js","./src/home-showcase.js","./src/icons.js","./src/layout.js","./src/menu-controls.js","./src/multiplayer.js","./src/peer-link.js","./src/duel/ai-client.js","./src/duel/ai-combat.js","./src/duel/ai-guidance.js","./src/duel/ai-knowledge.js","./src/duel/ai-learning.js","./src/duel/ai-memory.js","./src/duel/ai-physics.js","./src/duel/ai-turn.js","./src/duel/ai-worker.js","./src/duel/ai.js","./src/duel/arena-art.js","./src/duel/arena-layout.js","./src/duel/attack-arrows.js","./src/duel/battle-presentation.js","./src/duel/battle-timing.js","./src/duel/card-codes.js","./src/duel/card-identity.js","./src/duel/card-view.js","./src/duel/catalog.js","./src/duel/chain-art.js","./src/duel/choice-view.js","./src/duel/config.js","./src/duel/decks.js","./src/duel/declaration-art.js","./src/duel/declaration-icons.js","./src/duel/dom.js","./src/duel/duel-store.js","./src/duel/edison-data.js","./src/duel/edison-rules.js","./src/duel/edison.js","./src/duel/effects.js","./src/duel/engine.js","./src/duel/feedback.js","./src/duel/field-reader.js","./src/duel/field.js","./src/duel/flow.js","./src/duel/identities.js","./src/duel/intro.js","./src/duel/life-effects.js","./src/duel/log.js","./src/duel/motion.js","./src/duel/native-ai.js","./src/duel/native-engine.js","./src/duel/native-loader.js","./src/duel/native-prompts.js","./src/duel/peer-match.js","./src/duel/random.js","./src/duel/recovery.js","./src/duel/responses.js","./src/duel/routes.js","./src/duel/rules-manifest.js","./src/duel/saves.js","./src/duel/solo-catalog.js","./src/duel/ui.js","./src/duel/verify.js","./src/duel/viewport.js","./assets/card-back.jpg","./assets/emblem.svg","./assets/icon-180.png","./assets/icon-192.png","./assets/icon-512.png","./assets/icon-maskable-512.png","./assets/menu-art/black-rose.jpg","./assets/menu-art/blue-eyes.jpg","./assets/menu-art/dark-magician.jpg","./assets/menu-art/neos.jpg","./assets/menu-art/red-eyes.jpg","./assets/menu-art/stardust.jpg"];

const RULES = ["./vendor/ocgcore/runtime.json","./assets/solo/catalog.json","./assets/solo/pool-0.json","./assets/solo/pool-1.json","./assets/solo/pool-10.json","./assets/solo/pool-2.json","./assets/solo/pool-3.json","./assets/solo/pool-4.json","./assets/solo/pool-5.json","./assets/solo/pool-6.json","./assets/solo/pool-7.json","./assets/solo/pool-8.json","./assets/solo/pool-9.json","./assets/rules/manifest.json","./assets/rules/AGPL-3.0.txt","./assets/rules/CardScripts-README.md","./assets/rules/THIRD_PARTY_NOTICES.md","./assets/rules/CORE-LICENSE.txt","./assets/rules/LUA-COPYRIGHT.txt","./assets/rules/runtime-sources.json","./assets/rules/scripts-00.json","./assets/rules/scripts-01.json","./assets/rules/scripts-02.json","./assets/rules/scripts-03.json","./assets/rules/scripts-04.json","./assets/rules/scripts-05.json","./assets/rules/scripts-06.json","./assets/rules/scripts-07.json","./assets/rules/scripts-08.json","./assets/rules/scripts-09.json","./assets/rules/scripts-10.json","./assets/rules/scripts-11.json","./assets/rules/scripts-12.json","./assets/rules/scripts-13.json","./assets/rules/scripts-14.json","./assets/rules/scripts-15.json","./assets/rules/scripts-16.json","./assets/rules/scripts-17.json","./assets/rules/scripts-18.json","./assets/rules/scripts-19.json","./assets/rules/scripts-20.json","./assets/rules/scripts-21.json","./assets/rules/scripts-22.json","./assets/rules/scripts-23.json","./assets/rules/scripts-24.json","./assets/rules/scripts-25.json","./assets/rules/scripts-26.json","./assets/rules/scripts-27.json","./assets/rules/scripts-28.json","./assets/rules/scripts-29.json","./assets/rules/scripts-30.json","./assets/rules/scripts-31.json","./assets/rules/scripts-32.json","./assets/rules/scripts-33.json","./assets/rules/scripts-34.json","./assets/rules/scripts-35.json","./assets/rules/scripts-36.json","./assets/rules/scripts-37.json","./assets/rules/scripts-38.json","./assets/rules/cards-00.json","./assets/rules/cards-01.json","./assets/rules/cards-02.json","./assets/rules/cards-03.json","./assets/rules/cards-04.json","./assets/rules/cards-05.json","./assets/rules/cards-06.json","./assets/rules/cards-07.json","./assets/rules/cards-08.json","./vendor/ocgcore/dist/chunk-6GYI7QPM.js","./vendor/ocgcore/dist/chunk-L5TW24SS.js","./vendor/ocgcore/dist/index.js","./vendor/ocgcore/dist/ocgcore.jspi-ROQIC75H.js","./vendor/ocgcore/dist/ocgcore.jspi-W7UMOWZG.js","./vendor/ocgcore/dist/ocgcore.sync-MMMSWPBB.js","./vendor/ocgcore/dist/ocgcore.sync-ORIXRHXI.js","./vendor/ocgcore/lib/ocgcore.sync.mjs","./vendor/ocgcore/lib/ocgcore.sync.wasm"];
const INTEGRITY = {"./vendor/ocgcore/verified.js":"sha256-0nt8n9Al34ZPPxkReb8/QWV22AJQz8DGuMG9u2fm7gQ=","./index.html":"sha256-sQU4lpy3XSFbp70UCArr1jiWQHalj18XubTjS6yBkIU=","./manifest.webmanifest":"sha256-oID9NY8cwsxJ12hclOWjAg/VLqJD9KjdNPwmLx65tAo=","./arena.css":"sha256-agNY8rhvAm45d4xg40cVgELZoDqq+qlP52ZRX4rnJbw=","./battle.css":"sha256-AQj0D9LjTYJVuurSp+wg2LJ3oo46nhLH1wPvyD1dYCQ=","./duel.css":"sha256-2gP64wA3A9MiUtRuEIWUa9DhIh6vph00j3DK9M/O8iw=","./effects.css":"sha256-np6o/Cza3KRVNjltehFbd4h4VbtRaXMVUSTSO8kHFOo=","./interface.css":"sha256-i5UvO/Gs9syppX9CXSja4mCDr042m76wHAjWwKqb7ts=","./light.css":"sha256-L3emyeW2YpBXd8XIh4ViO+LiZw3ltZlkWllwmhZ+F7E=","./menus.css":"sha256-jSIcDYRzJ/iTXPOpThYqqY2XP/pk0C/PERLUHXZLOrE=","./styles.css":"sha256-JecBu8jCZSX+hhKECDQ2oxQ6r8g/qwJKwx6rHRCkzU8=","./theme.css":"sha256-+qsy2sWVhAieT578O8evWs1U0tCPWC3h4a7BsUKTQis=","./workshop.css":"sha256-PaihPOJEZs82fFdrhByV1dLV8sa0Y9zH4jxnvT18kE0=","./src/app.js":"sha256-Jswtx74wHgnir77XcDujO51I6NIDE9ClTxcECREtv7o=","./src/card-details.js":"sha256-IxY6a2QhMvxJj6rtPLC/L84D42Hq6dgV8rugBATpJ2A=","./src/card-filters.js":"sha256-YGgrnMWZ/LRhK5GZRXBk1J7tX78AlUPRDDMGWSRgQ+I=","./src/cards.js":"sha256-tj2t3idDnYIUjZx5eHGHLAEiYXkWl3tOI8/w4EHB1VI=","./src/core.js":"sha256-zlzolSmhF7ocV2nGL2BrxDGKAdqW2qODN+DJxn5pP3U=","./src/deck-view.js":"sha256-dy5eV/RWFH4N2hAkEr5CZrimOLOzk/bcAXd0pMER6DQ=","./src/display.js":"sha256-RLrpyFEYsVBb3w6QeT76PDKX35Budq3NKS4y84o+YPI=","./src/era.js":"sha256-AWtP4S5zIfXM0QcpIJMQQrjOzjXTeYjhz2MdWqjH1BU=","./src/home-showcase.js":"sha256-NyGxaSRrbeBFKGLVj/qJBj5y+CMTKmWCeZqFm61IsKM=","./src/icons.js":"sha256-JX5tKF54IbSvuIFqiv4FdyBhs143HcWbojoKSpptKO8=","./src/layout.js":"sha256-GVYes8yM2nPg+rOjcaE6qbwLfxfvuVLBG6O3TpQfNOU=","./src/menu-controls.js":"sha256-sTugU9FDdq16qCDmV/faBmjQa5m7yDJG104ubWXSb8c=","./src/multiplayer.js":"sha256-1XPDjaLZK96pGx3X5dTyKVvvz+/EPh3Url49CKZPCNU=","./src/peer-link.js":"sha256-iNbPbUH+PJUFvtKNusjsVwFGyRzOSmMx/G3Y6LabZcQ=","./src/duel/ai-client.js":"sha256-Xh9DxkipGzH/OCnURUTneeyhksQvpUwS5MSPsMOpXYI=","./src/duel/ai-combat.js":"sha256-+wpEA2eyXsjhpB4lDrJEiC55OLR30McoiwVqyCX4XLY=","./src/duel/ai-guidance.js":"sha256-GREUx/TVS4GmTF99C2AUinoIZj8eB2xulDYimmknIzA=","./src/duel/ai-knowledge.js":"sha256-lv1XsbuSJcatwzsxSmfgPno97Aw3xvzUHtKHnX/THRg=","./src/duel/ai-learning.js":"sha256-S3RSqPI3iBfyZ0m+izIk8XyyNuErq0m15t8JD89zLug=","./src/duel/ai-memory.js":"sha256-eg/7xZ2TEyLbVU29ymXK2GIYNyENLr54fQ/TmtMNfdM=","./src/duel/ai-physics.js":"sha256-FYptRpBJPvD0VJnj8wifm1r5jUUIiKNTvfTTjaKA+Fc=","./src/duel/ai-turn.js":"sha256-/ZWVGABOS0E6voF/W4+Uz2DEDkgWtEDJTgeTShqp9D4=","./src/duel/ai-worker.js":"sha256-+9nMhdw+8dmcoDethBGkf7+B9L/JaEcPHow19X/o+Ps=","./src/duel/ai.js":"sha256-QRVf70SxwMzL0C3SCKnnWI31qGhquKY4fDVAZ2HFNpg=","./src/duel/arena-art.js":"sha256-4hR68rVli6G8t7c019DjF0sd4qRgUYvFOZirWA90z2U=","./src/duel/arena-layout.js":"sha256-cP33HevUWoITvHmeH9ULketaSU9VeERY1SmFnJUEu+E=","./src/duel/attack-arrows.js":"sha256-qcyvHSyt0kdR9NqPT40WXvRE5+9WIzW4onlDVMNRfz4=","./src/duel/battle-presentation.js":"sha256-zijuYp2UotH4Jaw0jRpihDFNry1Siu4VyRTRzq6mywo=","./src/duel/battle-timing.js":"sha256-oDP23QRNdBnBrINoNE/RXs3lPYnbKF8oxK2bFOwdQHs=","./src/duel/card-codes.js":"sha256-lrrWxVD4JTLoD5SqlNO57bMNlaKHYDsfeBMCoaDBcFA=","./src/duel/card-identity.js":"sha256-bhSo7rl7nZNsuJ+TBTCdeeUPFc4cuOJMqY+xvOtezBI=","./src/duel/card-view.js":"sha256-ACUJmK56YSInjnxnRVq7mEjxH8Dqbi6Y1fGF/ZmPEPc=","./src/duel/catalog.js":"sha256-jEIBdh7ZDlCoeCaI409MSluFMGqgThe2tITbtVtyyRY=","./src/duel/chain-art.js":"sha256-mMKL36Q9Q3PO2NDnNHjVwXCNAr4KmgMrON2g8GnZdR8=","./src/duel/choice-view.js":"sha256-g01ZZK/iF/ytv9+kQr0DGTIUX7x2AFUSMOr0m+7oU44=","./src/duel/config.js":"sha256-Sj6e+6LCmTUh5b2zE/dMVx4RfSgcbQ/ZcOL7XYSPVTc=","./src/duel/decks.js":"sha256-FOtJftpzqqROavp8n07MY3Mr2taSwxQAOUvFl7uNKZo=","./src/duel/declaration-art.js":"sha256-Q0Ai+1cdQ91IH6FgoeNjSgtgit9B1i4yKlPEJnl6ltI=","./src/duel/declaration-icons.js":"sha256-6LueCxh90qLj96iewGVx6rtp5ouzsESFoKKOLhRDOTg=","./src/duel/dom.js":"sha256-1viS5hAxrh35HDOi6V12lSwg3Kvj1H5K04nIFWxgk+c=","./src/duel/duel-store.js":"sha256-bE9/q2Rzqt8+3i5DKddR+LkThpzIPUKpw10FXWy47Cw=","./src/duel/edison-data.js":"sha256-jP9hRyynanBWte/Ig9MNeEv3CYUcVmoPhZdLOUXlBhA=","./src/duel/edison-rules.js":"sha256-ZQkUojhrZeR9uN/LzREQq7G8OS2hPpE77gYUhtPlRm4=","./src/duel/edison.js":"sha256-WiWaS4OI3sEOyVOYfjLQLpwgqW9tEGLqraQsg5v1cAA=","./src/duel/effects.js":"sha256-o44iJeJ9mQnff2Bd0KJxv7HfsXdh91Qkeg0/X4u6HF4=","./src/duel/engine.js":"sha256-1VK15wLBOT3opor6Ou7nrndco/olQ1mifNW31/p6eDM=","./src/duel/feedback.js":"sha256-0SWVN7mC12odAe51j0A7wU1nnm/451Mf49oTKjtZh2A=","./src/duel/field-reader.js":"sha256-SJddxHFoFWLgsPzRSgBHtBozPZ1dN69Jj2otkFPKS5E=","./src/duel/field.js":"sha256-WjvIVumSgf9zprmvwyoxJZS6ViZEeUBVVnJTNTypOJQ=","./src/duel/flow.js":"sha256-p0sYo/H8+kefY5cwZ6TJjskwmfKaVIbzxSwSidBhsq8=","./src/duel/identities.js":"sha256-8UbMv1RA/Ns1U8Zo4worrlAvE8gfVSF3Okhsocrs+0w=","./src/duel/intro.js":"sha256-sLpYPyZoWdbgZ384FQCYIJWQtMYBt8e6pGRC2k/GL+4=","./src/duel/life-effects.js":"sha256-Vv7wAqrCggKhccvL1k1sN3eYlw2B41EgQcFTG+YOSKc=","./src/duel/log.js":"sha256-wk1x5KVb1qV+FlbZbGkNdsoGusPVZ9+V+N76UvLPubo=","./src/duel/motion.js":"sha256-IOTO0ce63groIFqyWdBPf7HUnm7Cqo5cD559bg7CuUE=","./src/duel/native-ai.js":"sha256-vWQ9q21w/LPMoaXysqdcdfp4/0p2mD2q6IANahTs76g=","./src/duel/native-engine.js":"sha256-Vdo2Qg40537OCWI4UANRWaPGawyIVxe2utC1rjpvz6A=","./src/duel/native-loader.js":"sha256-vHI3eCB/oKKzgjfhyv5tY90Ahgw4jonVgZC/LvUyBKc=","./src/duel/native-prompts.js":"sha256-qilDJSniVzKTb6oII4pggOgjvNt3G8BItlWUoP6zzeA=","./src/duel/peer-match.js":"sha256-uL9pqybuEcFkgpU9sRWU2OzRqjK3DaK3mskmLyAeMh0=","./src/duel/random.js":"sha256-Y7mCPlTj0JaKmHoWvTeV9P6zLWwI90p/Ziq4fHjs+H4=","./src/duel/recovery.js":"sha256-LS/zk8QCdNi+6y8q9cgLMdi9NjjodADPIycnIhN2Osw=","./src/duel/responses.js":"sha256-6fvAcTIHbxCaqPgiwwaS4veO1Nfg8fMRUSer3/HkcB8=","./src/duel/routes.js":"sha256-MArOmJd6fftCpekoCQnwdVj/s9elo2HIz2nKbPUl2TQ=","./src/duel/rules-manifest.js":"sha256-l+W/nhfM8wGonMYpO9jwChlsF2b2gdbcNui+Q8KYgZ8=","./src/duel/saves.js":"sha256-LehVLHPV7uARx3iXoMsvlqZILa59ubYBcqheO9urjGM=","./src/duel/solo-catalog.js":"sha256-zuDMkXS1zYHOqDCHcvGxY7UxIb8NLmh44iKq7pfRB1I=","./src/duel/ui.js":"sha256-UrbM1Q883W+7mUEO6cGNMJSXClUYrX9J97YUqAS0Ajg=","./src/duel/verify.js":"sha256-Lw5uNKHtvPJS0jP1Lkf5+i+4TPswOC04pkr+Smlaakc=","./src/duel/viewport.js":"sha256-5ToHxN8AxuGWDNVNN/jFbeAyCC47ELSqkE0KB1Nlxko=","./assets/card-back.jpg":"sha256-iz/ucFWwuBn/P4S7PJEnTNIH+fOjOWbiOcMJW5D5xlY=","./assets/emblem.svg":"sha256-RvS6nyM1e5SqB167D1BYX1mysg+6PVyB1V3HOLHSlFk=","./assets/icon-180.png":"sha256-RsAL0GF3BZ4pY4uy1JEUZgDmKbkTgizNOAXzUdaExwI=","./assets/icon-192.png":"sha256-4zQa75HV63J0K3lsQGHdnc2Zk4ctDvSiVq/p5bpOHkc=","./assets/icon-512.png":"sha256-YRH9EMc+B3j8qCh/fYItSwR1s/ggOxrpJXYLm7ee8bw=","./assets/icon-maskable-512.png":"sha256-GZIVdLC1gTrFiUIUnjER18CPZFhoLVXrt7r1tqZts54=","./assets/menu-art/black-rose.jpg":"sha256-kbD7PF7o0p3oe/ra+2zOKcY8bJJ5hLy/UIfrWo271rg=","./assets/menu-art/blue-eyes.jpg":"sha256-CfWyOZh1suZSP2gl1dGTdcgeOYuiSH0b1efYJUppFnE=","./assets/menu-art/dark-magician.jpg":"sha256-z/rTqagks9lTjazCOkR6m6UEcHmrhFM+nsgyhUTfJFw=","./assets/menu-art/neos.jpg":"sha256-2jF0I0oU3VcW1X95ZgSBRtZOHrhb5/CWCgLw9ofzQbE=","./assets/menu-art/red-eyes.jpg":"sha256-xLfAN1RvM3vckNdZcrlEPd4Id8r30foql+koeCwsz9I=","./assets/menu-art/stardust.jpg":"sha256-oYJLY3m7zT04UJDE7Pnsa9UIYse4FiIMC0ED7MSnQmA=","./vendor/ocgcore/runtime.json":"sha256-eFiB60H7rnJc7QgYs+yBYNnd/AewYkBZiUW7zwlXBrM=","./assets/solo/catalog.json":"sha256-LnHZTZrY5HEq66gIwMCY8TbOc59BTTB9UVpcylxAl6A=","./assets/solo/pool-0.json":"sha256-n2MoqGnidWxKH3P05abHqK9gEAEt2+cVwPzp8kuz9nU=","./assets/solo/pool-1.json":"sha256-TN0l6zu3YmKy8wGGhYuCh+xdBpw/iRYLOdzvUoH7AWA=","./assets/solo/pool-10.json":"sha256-gmteMvpn1/b2Y4yHuemNwCMsiHDr2GwXv02FwVElj/Q=","./assets/solo/pool-2.json":"sha256-Wo3ebssz94nCJbPEuddlh/4cx9LftFheGpHRqmgK0RU=","./assets/solo/pool-3.json":"sha256-iATevAH4SvyalSXTxwuVAQhWuesO1Y3NnzbRAsiwNvg=","./assets/solo/pool-4.json":"sha256-r6Sn2k4qfcV7aNg1dQVwe65GDjbY2jURF6za2Y1/9LM=","./assets/solo/pool-5.json":"sha256-Xmknuki0aMtb26nwjvahEelKeRS0ywBIvAHgYBuSZKI=","./assets/solo/pool-6.json":"sha256-R2hK5DYmbSc0PSzyRLMLnQo+5iwepqFaN26IBJNUz4w=","./assets/solo/pool-7.json":"sha256-zQTDGybwNllOmJ1JLntcC0oSYPhRl6j+C9Huf/X3evM=","./assets/solo/pool-8.json":"sha256-uUjrKHXG1yF7ChPpUhitaW4/POIlalZujQSW7OEO0m4=","./assets/solo/pool-9.json":"sha256-cAMtdzIqDlYCo9LfNHW44YZEJBk7aQ68P3YIX3OOOZU=","./assets/rules/manifest.json":"sha256-bOpDYAHRecAL+ZovQuUX4cBtnL8lSbOUK9OsqH4V3FQ=","./assets/rules/AGPL-3.0.txt":"sha256-hIahDEOTzuHCU5J2nd07LWwkLW7Hko4UFO//ffsvB+8=","./assets/rules/CardScripts-README.md":"sha256-HU4xJJc2DDxPGTATcgAmv2/oqaRvpbYbMCLFW9CKxCg=","./assets/rules/THIRD_PARTY_NOTICES.md":"sha256-KrNqOTjxG1AdxiahhxUL59ztvatxA3we5KhQE6r544M=","./assets/rules/CORE-LICENSE.txt":"sha256-jVa0BUaKrRH4erV2P5AeJ24I2WRv9chIGxditreJ6e0=","./assets/rules/LUA-COPYRIGHT.txt":"sha256-0F6OOxmapR/sfD1A8Fih5PmqdrsFh6n+IR8AyAD3Gp0=","./assets/rules/runtime-sources.json":"sha256-m++hTUkCL1aGzp6Hd4+Lat97lXoT7sPWZjrweWx5RTU=","./assets/rules/scripts-00.json":"sha256-PIx0eXbjr0GEiOONpblehqF5isr6EBj62rA1Sj6vXuk=","./assets/rules/scripts-01.json":"sha256-hWocPgroqwRzsZjTEQ0DFp6I5ictl6D/8DuSd5U7ScY=","./assets/rules/scripts-02.json":"sha256-Ak5W5yz0CVXgImiU2DkDpuiUnqgHriPMNYdB78aValo=","./assets/rules/scripts-03.json":"sha256-XuoMbfDAqn7Npu4AMw323qZ1ZqAWEAfq5HpEsU+QJ9o=","./assets/rules/scripts-04.json":"sha256-MITkmxH/VC37Kph/edvOl/kWyUWLMz8Vr+ErjpgKNi8=","./assets/rules/scripts-05.json":"sha256-H5g56Ljunp33gc2vQZ+LMf62IBabIb118U48v2Mn7nU=","./assets/rules/scripts-06.json":"sha256-UPQyYR3kO5zZP6J4WPw9qCt1hZmLlgKrI6DCxaeWWTE=","./assets/rules/scripts-07.json":"sha256-iom1GXI14SvUX6cBiXFxXL3Fu0CdR75pMdeAPexz4vQ=","./assets/rules/scripts-08.json":"sha256-zuJNBMzfaEgFBE8IKu2D1Xg7FQ9YGNodRLJirOGwnp8=","./assets/rules/scripts-09.json":"sha256-YikRdA+h51LNDQmwl6qmQYQeFn7AR2EKyYRjknWGBi4=","./assets/rules/scripts-10.json":"sha256-49L3UkYpL8l9Ohd7XvpVLHrfQ3v4caHv9PiyAdZCWVI=","./assets/rules/scripts-11.json":"sha256-Afe55uZPYEDrp3z0RAmgUkxzlfRVeO1PcvbfRnEUSRw=","./assets/rules/scripts-12.json":"sha256-qnlb1byvvdp+yxPxEE35KXm69tNaplk8l+8083GZOOQ=","./assets/rules/scripts-13.json":"sha256-I+lQmd3BrigOeolCtv1Wl6tlE1hYojRJc7I9RWnBXD0=","./assets/rules/scripts-14.json":"sha256-oOpAOFS7QnwneaIRc/AKIttEW0KwY3mgX3pc9f+y7WA=","./assets/rules/scripts-15.json":"sha256-8EdLJSBK4Ut01mBgpmqGSBwRVA0M45EKvM7Axe9pdhQ=","./assets/rules/scripts-16.json":"sha256-w5VEg++jhXKV1upThBdMBllJWuGnSMoMhZXhfNciS+k=","./assets/rules/scripts-17.json":"sha256-NoktKl7PHCOpfHhxlrejnC0rVmmFOvODH1PJ6h93qy0=","./assets/rules/scripts-18.json":"sha256-5Wl1xvIKJVHNiypDWU2wLLyC41ZBiPVXbQTJdE2p0rM=","./assets/rules/scripts-19.json":"sha256-jZlHDLdCR96BirQ5JA2Fjj8Aht8kaOp1YM9I4tZTThE=","./assets/rules/scripts-20.json":"sha256-1ZQMUdVghz6n02xE7Vu3pN49hSBJsJ99VDCMuT0HN+s=","./assets/rules/scripts-21.json":"sha256-GrnUboIbfO8BeBCuQ0b/n//ps5UA+pwQKOVnXdgNeFw=","./assets/rules/scripts-22.json":"sha256-Y8SBVqyETJzXGn2RgMI9X7ThkdCBcVqOIPosMV/odks=","./assets/rules/scripts-23.json":"sha256-EEahF4WFk1h/uLAWXlEblN+B4GGjzkfJ23ELHrprUbU=","./assets/rules/scripts-24.json":"sha256-IWuMPUth9u8s1KUNR2PX+YBoFqo4ejLOBbvHTCXHhDs=","./assets/rules/scripts-25.json":"sha256-SZMXDG34lbwjAQJOo/lhZ+0FmoDMpN7kD7TugU1tiqY=","./assets/rules/scripts-26.json":"sha256-8jP+xjYsdgX9yiTt1PWYsET2toMN1z+RWo6V3gZVSLI=","./assets/rules/scripts-27.json":"sha256-0gRn/CejI+UvUG0mc3BhPDOR6qKH+tdijv8JVD6jUK8=","./assets/rules/scripts-28.json":"sha256-cEHlI01W8DZw+AnhaSi4LBxscOaKqFGr/s8F16uJ6Gc=","./assets/rules/scripts-29.json":"sha256-3/Y9KVS3MfIGHfNhUR1dghgPRBnASXkHLI02qFKB3vk=","./assets/rules/scripts-30.json":"sha256-hQdvmEAtacA3+3aCop2gy6Bw38pktCp77sPkJ5Oq5T8=","./assets/rules/scripts-31.json":"sha256-J9VQRBONqVlbAJmrS5D4ytiH4kvTEafrdPKW5bS/y8A=","./assets/rules/scripts-32.json":"sha256-MpK0Uj2/kSGi0FWQPuIkDlZPdG9SuRW6qFIdY534Cqs=","./assets/rules/scripts-33.json":"sha256-0WrzwZm37t+qVW1BTUh4LANz5dWxkUPLLUarlU2u4WU=","./assets/rules/scripts-34.json":"sha256-cV9MJC8j+/8yHmZw5JHIjl1VoNPPYtJdaWVVa2fb23Y=","./assets/rules/scripts-35.json":"sha256-vSmaAnSKQjNiTTOA78UdY+p5RpxKA8XHmnNJtTOjy1w=","./assets/rules/scripts-36.json":"sha256-Qseu8Ju4FHhKX+IU6P5QMsA/fGdGPUewaN2A2WUQxEo=","./assets/rules/scripts-37.json":"sha256-oruBKRV8X+h63WwB9UD3Re1dkD8XDuopBxKyiXhaXIs=","./assets/rules/scripts-38.json":"sha256-z3dIgu/H66GkVW0S0JqmQot/ToNKo8AN2xf+NAq0SWU=","./assets/rules/cards-00.json":"sha256-DkFLRK34GCFcFMETRzbnW05hGbQHDhUQR0wBWIRRxIg=","./assets/rules/cards-01.json":"sha256-BjRWUHBd39Yra1sZ+JzYbmRmuKONnZ/gyL2LyAryNXI=","./assets/rules/cards-02.json":"sha256-AEQF8v1GTfzwWPZDCy7gBKnwli9voQ7cP8Jye4bo+JM=","./assets/rules/cards-03.json":"sha256-hx+GbXvPkYtx3jA4YcRakSM+rC3NKQZrKZl2EVOGROk=","./assets/rules/cards-04.json":"sha256-fKap/iK/zRo+BuQ+WQ0oxCcBj9jAxTQTJ8NWfDFJHZw=","./assets/rules/cards-05.json":"sha256-SqdXtjI59TQm/M1vbMkTBOPGuUUGzQFqsQoAa0iyn7Y=","./assets/rules/cards-06.json":"sha256-nKwtUuXkfrWsVpFU0RB063UfcqT/5gqpai18n125EYw=","./assets/rules/cards-07.json":"sha256-AyaKFrOwRaGih4IZ8q9de2cQsezIaory/l+S5JUlnRY=","./assets/rules/cards-08.json":"sha256-RL4urq1LSfNr9oKo+R4ALNTXAySimLzYVPDBkVAGdh4=","./vendor/ocgcore/dist/chunk-6GYI7QPM.js":"sha256-UMy/oD+qWJAVC6a0ZB61Tp85a9w90ukCtebZpJSn4RQ=","./vendor/ocgcore/dist/chunk-L5TW24SS.js":"sha256-xCMAJFHZc2JDWx0PKwQ6f6hI/vonoF72tBHDX/d8UFc=","./vendor/ocgcore/dist/index.js":"sha256-nDDmTLrtxEhs/LTHw/ycfZO0EIImL/6aqJhHjSoSJvg=","./vendor/ocgcore/dist/ocgcore.jspi-ROQIC75H.js":"sha256-BZp+DtoHy1nVoaIkZ2wcEuCT+y5+NzbPCaDGVuHwObY=","./vendor/ocgcore/dist/ocgcore.jspi-W7UMOWZG.js":"sha256-BiklNGzuMRvcgtLcv1ovCPAb3tk71dZZZ4a9HRcBPrY=","./vendor/ocgcore/dist/ocgcore.sync-MMMSWPBB.js":"sha256-rHMcJlFbG/a0l3EcW3jJJt8DMZbM2/iWGseSZxCyg0U=","./vendor/ocgcore/dist/ocgcore.sync-ORIXRHXI.js":"sha256-2yHTOL2i6UZ/lzNj5eBpuiyk2qBfptCnG7U6ACfGB44=","./vendor/ocgcore/lib/ocgcore.sync.mjs":"sha256-9FI61cLp8UyHNqka2U6ef4KDiDo2B3gfQK/erifN+Cg=","./vendor/ocgcore/lib/ocgcore.sync.wasm":"sha256-dBUzem+IZTs44Q+qOgh8Clq2TdJ6fXz4oeaHJ0fFwmU="};
const shellURLs = new Set([...SHELL,...RULES].map(path=>new URL(path,self.registration.scope).href));
const requests=paths=>[...new Set(paths)].map(path=>new Request(new URL(path,self.registration.scope),{
  cache:'reload',integrity:INTEGRITY[path]||''
}));
async function announce(message){
  const clients=await self.clients?.matchAll?.({includeUncontrolled:true});
  for(const client of clients||[])if(client.url.startsWith(self.registration.scope))client.postMessage({type:'atlas-pack',message});
}
async function installPack(repair=false){
  const cache=await caches.open(SHELL_CACHE);
  if(!repair){
    await cache.addAll(requests(SHELL));
    await announce('App ready. Installing offline Solo rules…');
  }
  try{
    // Cache.addAll is atomic. A failed repair leaves existing entries alone.
    await cache.addAll(requests(RULES));
    await announce('Offline Solo pack ready.');
  }catch(error){
    await announce('Offline rules incomplete. Reconnect and repair in Settings.');
    // A first visit may still use the archive. Never retire a working release
    // for an incomplete update or replace a verified pack on repair failure.
    if(repair||(await caches.keys()).some(k=>k.startsWith(PREFIX+':shell-')&&k!==SHELL_CACHE))throw error;
  }
}
self.addEventListener('install',event=>event.waitUntil(installPack()));
self.addEventListener('message',event=>{
  if(event.data?.type==='repair-pack')event.waitUntil(installPack(true));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX + ':shell-') && key !== SHELL_CACHE).map(key => caches.delete(key)))));
});
let nextImageFetch = 0;
const imageRequests = new Map();
const IMAGE_LIMIT=800,BYTE_LIMIT=64*1024*1024;
// Opaque cross-origin responses hide the transfer size. Budget 80 KiB for
// thumbnails and 512 KiB for full cards until a readable length is available.
const artSize=(url,response)=>Number(response?.headers?.get('content-length'))||(url.includes('cards_small/')?81920:524288);
const recent=new Map();
let initialized=false,writes=Promise.resolve();
function touch(url,size){
  recent.delete(url);recent.set(url,size);
}
async function trimImages(cache,keep=IMAGE_LIMIT){
  let bytes=[...recent.values()].reduce((n,v)=>n+v,0);
  for(const [url,size] of recent){
    if(recent.size<=keep&&bytes<=BYTE_LIMIT)break;
    await cache.delete(new Request(url));recent.delete(url);bytes-=size;
  }
}
function storeImage(cache,request,response){
  if(!cache||!cache.keys)return;
  writes=writes.then(async()=>{
    if(!initialized){
      for(const key of await cache.keys())if(!recent.has(key.url))recent.set(key.url,artSize(key.url));
      initialized=true;
    }
    try{await cache.put(request,response.clone());}
    catch{
      await trimImages(cache,Math.max(0,recent.size-100));
      await cache.put(request,response.clone());
    }
    touch(request.url,artSize(request.url,response));
    await trimImages(cache);
  }).catch(()=>{initialized=false;recent.clear();});
  return writes;
}
// A single device pulls at most 8 uncached images per second. Never prefetch the archive.
function imageResponse(request) {
  if (imageRequests.has(request.url)) return imageRequests.get(request.url).then(response => response.clone());
  const pending = (async () => {
    let cache;
    try {
      cache = await caches.open(IMAGE_CACHE);
      const cached = await cache.match(request);
      if (cached) {touch(request.url,artSize(request.url,cached));return cached;}
    } catch { /* A blocked/evicted cache must not prevent live card art. */ }
    if(request.signal?.aborted)return Response.error();
    const now = Date.now(), slot = Math.max(now, nextImageFetch);
    nextImageFetch = slot + 125;
    if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
    if(request.signal?.aborted)return Response.error();
    try {
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') {
        await storeImage(cache, request, response);
      }
      return response;
    } catch { return Response.error(); }
  })();
  imageRequests.set(request.url, pending);
  pending.then(() => imageRequests.delete(request.url), () => imageRequests.delete(request.url));
  return pending.then(response => response.clone());
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname === 'images.ygoprodeck.com' && /^\/images\/cards(?:_small)?\/\d+\.jpg$/.test(url.pathname)) {
    event.respondWith(imageResponse(event.request)); return;
  }
  if (event.request.mode === 'navigate' && event.request.url.startsWith(self.registration.scope)) {
    // Navigation uses the same installed release as its scripts and styles.
    // Installation refreshes HTTP-cached files before activation. Open sessions keep their installed release.
    event.respondWith((async () => {
      try { const cached = await (await caches.open(SHELL_CACHE)).match(new URL('./index.html', self.registration.scope).href); if (cached) return cached; }
      catch { /* Storage unavailable: still allow an online launch. */ }
      return fetch(event.request);
    })()); return;
  }
  if (shellURLs.has(event.request.url)) {
    // Cached release assets stay together; a new worker installs the next complete shell.
    event.respondWith((async () => {
      try { const cached = await (await caches.open(SHELL_CACHE)).match(event.request); if (cached) return cached; }
      catch { /* Online scripts/styles still load if Cache Storage is unavailable. */ }
      return fetch(event.request);
    })());
  }
});
