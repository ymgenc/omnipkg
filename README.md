# 🪐 Omnipkg

> An ultra-sleek, interactive CLI package manager and dashboard for Pop!_OS and Debian-based Linux systems. Manage Apt, Snap, Flatpak, NPM, and PIP packages in a beautiful, unified grid.

<p align="center">
  <img src="icon.png" width="150" alt="Omnipkg Logo" style="border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.5);" />
</p>

---

## ✨ Features

- **🛸 Five Package Managers, One Dashboard**: Unified, concurrent scanning of **Apt**, **Snap**, **Flatpak**, global **NPM** modules, and user-space **PIP** packages.
- **🛡️ Precise Smart Filtering**: Automatically screens out core system components, kernel modules, low-level libraries (`lib*`), translation packages, and system metapackages. **Only shows packages you actually installed and care about.**
- **🖥️ Gorgeous Tabular TUI Grid**: Displays packages in a perfectly-aligned visual grid separated by clean dividers (`│`). Highly customizable and scales dynamically to fit your full-screen terminal height!
- **⚡ Super-Fast Autocomplete Search**: Interactive fuzzy-search allows you to search by name, size, description, or package manager as you type.
- **🚀 One-Time Password Caching**: Prompts for `sudo` authentication once at startup (using `sudo -v`) to cache credentials. Enjoy seamless updates and uninstalls without typing your password repeatedly!
- **📦 Seamless Subprocess Execution**: Safe update and uninstall commands piped directly to your terminal (`stdio: 'inherit'`), providing real-time log outputs and allowing secure standard OS password prompts.

---

## 🎨 Tabular Grid Layout Preview

Omnipkg automatically detects your terminal height at startup and draws a perfectly aligned responsive column layout:

```text
💎  Discord                │ 0.55 GB   │ Flatpak application from flathub
📦  Google Chrome          │ 0.28 GB   │ The web browser from Google
🟢  pnpm                   │ 0.04 GB   │ Global Node.js package
🚀  Ngrok                  │ 0.03 GB   │ Snap package by ngrok-publisher
```

---

## 🚀 Setup & Installation

### 📋 Prerequisites

Make sure you have `node` (v18+) and `npm` installed.

### 📥 1. Clone & Install Dependencies

Clone this repository and run `npm install` inside the project folder:

```bash
git clone https://github.com/yourusername/omnipkg.git
cd omnipkg
npm install
```

### ⚡ 2. Complete System Installation

We provide a robust system installer script that automatically makes the program executable, sets up a global shortcut, and adds it to your graphical desktop application menu with a beautiful minimalist icon:

```bash
./install.sh
```

---

## 🎮 Usage

Once installed, you can launch **Omnipkg** in two ways:

### 1. Direct Terminal Command
Open any terminal and simply type:
```bash
omnipkg
```

### 2. Graphical Application Menu
Press the **Super** key (Windows key) on your keyboard, search for **"Omnipkg"**, and launch it directly as a graphical desktop application!

---

## 🛠️ Package Operations

When you select an application from the grid, an action menu is presented:

* **ℹ️ Details**: View structured metadata (package ID, version, origin, full description, and precise disk space in GB).
* **🔄 Update**: Triggers a safe upgrade sequence:
  * **Apt**: `sudo apt install --only-upgrade <pkg>`
  * **Snap**: `sudo snap refresh <pkg>`
  * **Flatpak**: `flatpak update <pkg>`
  * **NPM**: `npm install -g <pkg>@latest`
  * **PIP**: `pip3 install --upgrade --user <pkg>`
* **🗑️ Uninstall (Delete)**: Safely purges/removes the package with built-in confirmation safety (defaults to `No` to prevent accidental keypresses).

---

## 📜 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<p align="center">
  Made with 💙 for the Open Source Developer Community.
</p>
