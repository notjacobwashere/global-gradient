# GlobalGradient

GlobalGradient gives solid Discord role colors a native two-color gradient on your client. It keeps the base shade and blends the second stop 20% toward white or black, depending on brightness. Existing gradient and holographic styles retain their colors.

Enable **Holographic Self** in the plugin settings to use Discord’s holographic palette for your own name in chat, replies, DMs, and member lists. Restart Discord after changing the setting. All effects are local.

**Gradient User Mentions** is off by default. Enable it to apply the same role palette to direct @username mentions wherever Discord displays role colors in names. With Holographic Self also enabled, mentions of you use the holographic palette in servers and DMs. Restart Discord after changing either option. **Glowing Self Mentions** is off by default and adds a soft halo around direct mentions of the signed-in account when both options are enabled.

## Windows installer

Download **GlobalGradient-Setup.exe** from the [latest release](https://github.com/notjacobwashere/global-gradient/releases/latest). Setup targets Discord Desktop with a Vencord source checkout at revision `d07030c0968e31e41caa0c35fda0ef8ae63a079e`. The checkout needs pnpm, installed dependencies, and the same custom plugin sources as your Discord build.

1. Quit Discord from the system tray and run setup.
2. Select the Vencord source checkout when prompted.
3. Launch Discord and enable **GlobalGradient** under **Vencord → Plugins**.

Setup compares the existing user-plugin sources and backs up the renderer before replacing it. For rollback, quit Discord and restore the renderer files from the backup folder printed in the setup log.

## Install from source

Copy `globalGradient` into `src/userplugins` and follow the [Vencord custom plugin guide](https://docs.vencord.dev/installing/custom-plugins/). Discord can change the internal rendering code that the plugin patches. The initial release was checked against Discord Canary 1.0.1390 and Vencord d07030c.

Author: **notjacobwashere**. GPL-3.0-or-later.


