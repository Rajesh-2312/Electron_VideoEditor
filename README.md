# CineForge 4K - Desktop Video Editor

CineForge 4K is a desktop video editor built with Electron, React, TypeScript, and Vite. It provides media import, timeline editing, playback, trimming, video previews, undo/redo controls, and 4K export with hardware acceleration options.

![CineForge 4K export screen](public/screenshots/export-video.png)

## Features

- Import MP4, MOV, MKV, AVI, WebM, MPEG, MP3, WAV, AAC, and other supported media files
- Arrange and trim clips on a timeline
- Preview and play edited footage
- Use 4K UHD, Full HD, TikTok, Master Mezzanine, and custom export presets
- Configure resolution, frame rate, codec, container, bitrate, audio, and color settings
- Export with bundled FFmpeg and hardware acceleration support

## Requirements

- Windows 10 or Windows 11
- [Node.js](https://nodejs.org/) 20 or newer
- npm, included with Node.js
- Git, for cloning the repository

FFmpeg and FFprobe are bundled through npm packages, so a separate system FFmpeg installation is not required.

## Installation

1. Clone the repository:

   ```powershell
   git clone https://github.com/Rajesh-2312/Electron_VideoEditor.git
   cd Electron_VideoEditor
   ```

2. Install dependencies:

   ```powershell
   npm install
   ```

3. Start the application:

   ```powershell
   npm run electron
   ```

The Vite development server and Electron window will start together.

## Build a Windows Application

Create the production build and packaged Electron application:

```powershell
npm run electron:build
```

The generated application and installer files will be written to the output directory configured by Electron Builder.

## Development Commands

- `npm run dev` - Start the Vite web development server
- `npm run electron` - Start Vite and Electron together
- `npm run build` - Build the React and TypeScript application
- `npm run lint` - Run Oxlint
- `npm run preview` - Preview the production web build
- `npm run electron:build` - Build the production Electron application
