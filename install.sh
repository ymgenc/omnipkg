#!/usr/bin/env bash

# Omnipkg - Interactive CLI Package Manager System Installer
# Sets up global executable and desktop application entry with the premium icon

echo "=============================================="
echo "   OMNIPKG SYSTEM INSTALLATION IN PROGRESS    "
echo "=============================================="
echo

# 1. Ensure absolute paths
PROJECT_DIR="/home/ymgenc/Coding/pkg-manager-cli"
ICON_PATH="$PROJECT_DIR/icon.png"
LAUNCHER_PATH="/usr/local/bin/omnipkg"
DESKTOP_DIR="/home/ymgenc/.local/share/applications"
DESKTOP_FILE="$DESKTOP_DIR/omnipkg.desktop"

# 2. Make index.js executable
echo "-> Setting executable permission on index.js..."
chmod +x "$PROJECT_DIR/index.js"

# 3. Create the launcher wrapper in /usr/local/bin
echo "-> Creating global launcher at /usr/local/bin/omnipkg..."
echo "*(Administrator password may be requested to write to /usr/local/bin)*"

# We write a temp file first, then copy with sudo
TEMP_LAUNCHER=$(mktemp)
cat << 'EOF' > "$TEMP_LAUNCHER"
#!/usr/bin/env bash
# omnipkg - Omni Package Manager Launcher

# Load NVM if it exists to ensure Node is available globally and graphically
export NVM_DIR="/home/ymgenc/.nvm"
if [ -s "$NVM_DIR/nvm.sh" ]; then
    source "$NVM_DIR/nvm.sh"
fi

# Run main script
node /home/ymgenc/Coding/pkg-manager-cli/index.js "$@"
EOF

# Copy to /usr/local/bin and make executable for all users (755)
sudo cp "$TEMP_LAUNCHER" "$LAUNCHER_PATH"
sudo chmod 755 "$LAUNCHER_PATH"
rm "$TEMP_LAUNCHER"

# 4. Create Desktop Entry
echo "-> Creating Desktop Application Entry..."
mkdir -p "$DESKTOP_DIR"

cat << EOF > "$DESKTOP_FILE"
[Desktop Entry]
Version=1.0
Type=Application
Name=Omnipkg
Comment=Omni Package Manager for Apt, Snap, Flatpak, NPM, and PIP
Exec=/usr/local/bin/omnipkg
Icon=$ICON_PATH
Terminal=true
Categories=System;Utility;Settings;
Keywords=package;apt;snap;flatpak;npm;pip;manager;update;uninstall;omnipkg;omni;
EOF

chmod +x "$DESKTOP_FILE"

# Remove any old syspkg desktop files to avoid clutter
rm -f "$DESKTOP_DIR/syspkg.desktop"
sudo rm -f "/usr/local/bin/syspkg"

# 5. Refresh desktop applications database
echo "-> Refreshing desktop application database..."
if command -v update-desktop-database &> /dev/null; then
    update-desktop-database "$DESKTOP_DIR" &> /dev/null
fi

echo
echo "=============================================="
echo "      INSTALLATION COMPLETED SUCCESSFULLY!    "
echo "=============================================="
echo "You can now launch the application in two ways:"
echo " 1. Type 'omnipkg' in any terminal."
echo " 2. Search for 'Omnipkg' in your Pop!_OS Application Menu."
echo "=============================================="
