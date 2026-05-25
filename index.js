#!/usr/bin/env node
import { spawn, execSync } from 'child_process';
import prompts from 'prompts';
import chalk from 'chalk';
import ora from 'ora';

// Colors for each package manager
const SOURCE_THEMES = {
  apt: {
    label: 'Apt',
    color: chalk.blue,
    badge: chalk.bgBlue.black(' APT '),
    icon: '📦',
  },
  snap: {
    label: 'Snap',
    color: chalk.magenta,
    badge: chalk.bgMagenta.black(' SNAP '),
    icon: '🚀',
  },
  flatpak: {
    label: 'Flatpak',
    color: chalk.green,
    badge: chalk.bgGreen.black(' FLATPAK '),
    icon: '💎',
  },
  npm: {
    label: 'NPM',
    color: chalk.red,
    badge: chalk.bgRed.black(' NPM '),
    icon: '🟢',
  },
  pip: {
    label: 'PIP',
    color: chalk.yellow,
    badge: chalk.bgYellow.black(' PIP '),
    icon: '🐍',
  }
};

/**
 * Safely checks if a command is available on the system.
 */
function isCommandAvailable(cmd) {
  try {
    execSync(`which ${cmd}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs a command and returns its stdout.
 */
function runCommand(cmd, args = []) {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args);
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    proc.on('close', (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

/**
 * Executes a process interactively (inheriting stdio) so the user can see progress and enter sudo passwords.
 */
function runInteractiveCommand(cmd, args) {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args, { stdio: 'inherit' });
    proc.on('close', (code) => {
      resolve(code === 0);
    });
  });
}

/**
 * Safely calculates directory size in KB using standard 'du -s -L -k'
 */
async function getDirectorySize(dirPath) {
  try {
    const res = await runCommand('du', ['-s', '-L', '-k', dirPath]);
    if (res.code === 0) {
      const parts = res.stdout.trim().split(/\s+/);
      if (parts[0]) {
        return parseFloat(parts[0]);
      }
    }
  } catch {}
  return 0;
}

/**
 * Converts a raw size string or number (in KB) to Gigabytes (GB)
 */
function convertToGB(sizeStr, defaultUnit = 'kb') {
  if (sizeStr === undefined || sizeStr === null) return 0;
  if (typeof sizeStr === 'number' || !isNaN(sizeStr)) {
    const kb = parseFloat(sizeStr);
    return kb / (1024 * 1024);
  }

  const cleanStr = String(sizeStr).replace(/,/g, '').trim();
  const match = cleanStr.match(/^([0-9.]+)\s*([a-zA-Z]*)/);
  if (!match) return 0;

  const num = parseFloat(match[1]);
  const unit = (match[2] || defaultUnit).toLowerCase();

  if (unit.startsWith('g')) return num;
  if (unit.startsWith('m') || unit === 'm') return num / 1024;
  if (unit.startsWith('k') || unit === 'k') return num / (1024 * 1024);
  if (unit.startsWith('b')) return num / (1024 * 1024 * 1024);
  return num / 1024;
}

/**
 * Format a GB number to a premium readable string
 */
function formatGB(gb) {
  if (!gb || gb <= 0) return '0.00 GB';
  if (gb < 0.01) {
    if (gb < 0.001) return '<0.001 GB';
    return `${gb.toFixed(3)} GB`;
  }
  return `${gb.toFixed(2)} GB`;
}

// ==========================================
// SCANNERS
// ==========================================

/**
 * Scan APT user-installed packages
 */
async function scanApt() {
  if (!isCommandAvailable('apt-mark') || !isCommandAvailable('dpkg-query')) return [];

  const manualRes = await runCommand('apt-mark', ['showmanual']);
  if (manualRes.code !== 0) return [];

  const manualPackages = manualRes.stdout.split('\n')
    .map(p => p.trim())
    .filter(p => p.length > 0);

  if (manualPackages.length === 0) return [];

  // Excluded Priority and Section filters (excluding low level libs/localization/kernel)
  const excludedPriorities = new Set(['required', 'important', 'standard']);
  const excludedSections = ['libs', 'oldlibs', 'introspection', 'localization', 'fonts', 'perl', 'python', 'kernel', 'metapackages', 'text', 'translations', 'doc'];
  const excludedPrefixes = ['hunspell-', 'hyphen-', 'mythes-', 'language-pack-', 'libreoffice-help-', 'lib'];

  // Run dpkg-query in a single call to be extremely fast and efficient
  const queryRes = await runCommand('dpkg-query', [
    '-W',
    '-f=${Package}|${Priority}|${Section}|${Version}|${Installed-Size}|${Description}\n',
    ...manualPackages
  ]);

  const packages = [];
  const lines = queryRes.stdout.split('\n');

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split('|');
    if (parts.length < 6) continue;

    const [pkg, prio, sec, version, sizeKb, ...descParts] = parts;
    const rawDesc = descParts.join('|'); // Rejoin in case description contained pipes

    // 1. Filter out by prefix
    if (excludedPrefixes.some(pref => pkg.startsWith(pref))) continue;

    // 2. Filter out by priority
    if (excludedPriorities.has(prio)) continue;

    // 3. Filter out by section
    if (excludedSections.some(secPref => sec.startsWith(secPref))) continue;

    // Extract first line of description (the summary)
    const cleanDesc = rawDesc.split('\n')[0].trim();

    // Map some common package IDs to friendly names for better presentation
    let friendlyName = pkg;
    if (pkg === 'google-chrome-stable') friendlyName = 'Google Chrome';
    else if (pkg === 'code') friendlyName = 'VS Code';
    else if (pkg === 'docker.io') friendlyName = 'Docker';
    else if (pkg === 'cosmic-term') friendlyName = 'Cosmic Terminal';

    packages.push({
      id: pkg,
      name: friendlyName,
      version: version,
      source: 'apt',
      description: cleanDesc || 'Apt package',
      sizeGB: convertToGB(sizeKb),
      raw: { priority: prio, section: sec }
    });
  }

  return packages;
}

/**
 * Scan Snap user-installed packages
 */
async function scanSnap() {
  if (!isCommandAvailable('snap')) return [];

  const res = await runCommand('snap', ['list']);
  if (res.code !== 0) return [];

  const lines = res.stdout.split('\n');
  const packages = [];
  const excludedSnaps = new Set(['core', 'snapd', 'bare', 'gtk-common-themes']);

  // First line is header
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Split by multiple spaces
    const parts = line.split(/\s+/);
    if (parts.length < 5) continue;

    const [name, version, rev, tracking, publisher, ...notesParts] = parts;
    const notes = notesParts.join(' ');

    if (excludedSnaps.has(name) || name.startsWith('core') || notes.includes('base') || notes.includes('snapd')) {
      continue;
    }

    const sizeKb = await getDirectorySize(`/snap/${name}/current`);

    packages.push({
      id: name,
      name: name.charAt(0).toUpperCase() + name.slice(1), // Friendly capitalize
      version: version,
      source: 'snap',
      description: `Snap package by ${publisher || 'unknown'} (Rev ${rev})`,
      sizeGB: convertToGB(sizeKb),
      raw: { rev, tracking, publisher, notes }
    });
  }

  return packages;
}

/**
 * Scan Flatpak user applications
 */
async function scanFlatpak() {
  if (!isCommandAvailable('flatpak')) return [];

  const res = await runCommand('flatpak', ['list', '--app', '--columns=name,application,version,size,origin']);
  if (res.code !== 0) return [];

  const lines = res.stdout.split('\n');
  const packages = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Flatpak columns are tab-separated
    const parts = trimmed.split('\t');
    if (parts.length < 5) continue;

    const [name, appId, version, sizeStr, origin] = parts.map(p => p.trim());

    packages.push({
      id: appId,
      name: name,
      version: version || 'unknown',
      source: 'flatpak',
      description: `Flatpak application from ${origin}`,
      sizeGB: convertToGB(sizeStr),
      raw: { origin }
    });
  }

  return packages;
}

/**
 * Scan Global NPM packages
 */
async function scanNpm() {
  if (!isCommandAvailable('npm')) return [];

  const res = await runCommand('npm', ['list', '-g', '--depth=0', '--json']);
  if (res.code !== 0) return [];

  const rootRes = await runCommand('npm', ['root', '-g']);
  const npmRoot = rootRes.stdout.trim();

  const packages = [];
  try {
    const data = JSON.parse(res.stdout);
    if (data.dependencies) {
      const excluded = new Set(['npm', 'corepack']);
      for (const [name, info] of Object.entries(data.dependencies)) {
        if (excluded.has(name)) continue;

        const sizeKb = npmRoot ? await getDirectorySize(`${npmRoot}/${name}`) : 0;

        packages.push({
          id: name,
          name: name,
          version: info.version || 'unknown',
          source: 'npm',
          description: 'Global Node.js package',
          sizeGB: convertToGB(sizeKb),
          raw: {}
        });
      }
    }
  } catch {
    // Ignore JSON parse errors
  }

  return packages;
}

/**
 * Scan User PIP packages
 */
async function scanPip() {
  if (!isCommandAvailable('pip3')) return [];

  const res = await runCommand('pip3', ['list', '--user', '--format=json']);
  if (res.code !== 0) return [];

  const siteRes = await runCommand('python3', ['-m', 'site', '--user-site']);
  const pipRoot = siteRes.stdout.trim();

  const packages = [];
  try {
    const data = JSON.parse(res.stdout);
    if (Array.isArray(data)) {
      for (const pkg of data) {
        let sizeKb = 0;
        if (pipRoot) {
          sizeKb = await getDirectorySize(`${pipRoot}/${pkg.name}`);
          if (sizeKb === 0) {
            // Python replaces dashes with underscores in directory names
            sizeKb = await getDirectorySize(`${pipRoot}/${pkg.name.replace(/-/g, '_')}`);
          }
        }

        packages.push({
          id: pkg.name,
          name: pkg.name,
          version: pkg.version || 'unknown',
          source: 'pip',
          description: 'User-space Python package',
          sizeGB: convertToGB(sizeKb),
          raw: {}
        });
      }
    }
  } catch {
    // Ignore JSON parse errors
  }

  return packages;
}

/**
 * Scan all sources concurrently and return a flat list
 */
async function scanAllPackages() {
  const spinner = ora({
    text: chalk.cyan('Scanning user-installed packages...'),
    color: 'cyan'
  }).start();

  try {
    const [apt, snap, flatpak, npm, pip] = await Promise.all([
      scanApt(),
      scanSnap(),
      scanFlatpak(),
      scanNpm(),
      scanPip()
    ]);

    const all = [...apt, ...snap, ...flatpak, ...npm, ...pip];
    
    spinner.succeed(chalk.green(`Scan complete! Found ${all.length} user packages.`));
    return all;
  } catch (error) {
    spinner.fail(chalk.red('An error occurred during package scan.'));
    console.error(error);
    return [];
  }
}

// ==========================================
// WORKFLOWS & INTERACTION
// ==========================================

/**
 * Render package card in details screen
 */
function showPackageDetails(pkg) {
  const theme = SOURCE_THEMES[pkg.source];
  const border = chalk.gray('═'.repeat(60));
  
  console.clear();
  console.log(border);
  console.log(chalk.bold(`  ${theme.icon}  Application Information`));
  console.log(border);
  console.log(`  ${chalk.bold('Application Name:')}   ${theme.color.bold(pkg.name)}`);
  console.log(`  ${chalk.bold('Package ID:')}         ${chalk.cyan(pkg.id)}`);
  console.log(`  ${chalk.bold('Source:')}             ${theme.badge}`);
  console.log(`  ${chalk.bold('Current Version:')}    ${chalk.yellow(pkg.version)}`);
  if (pkg.sizeGB) {
    console.log(`  ${chalk.bold('Disk Space:')}        ${chalk.cyan(formatGB(pkg.sizeGB))}`);
  }
  console.log(`  ${chalk.bold('Description:')}       ${chalk.white(pkg.description)}`);
  
  if (Object.keys(pkg.raw).length > 0) {
    console.log(chalk.gray('─'.repeat(60)));
    console.log(chalk.bold('  Additional Metadata:'));
    for (const [key, value] of Object.entries(pkg.raw)) {
      if (value) {
        console.log(`    • ${chalk.bold(key)}: ${chalk.white(value)}`);
      }
    }
  }
  console.log(border);
}

/**
 * Handle package action flow (Update / Delete / Details)
 */
async function handlePackageAction(pkg, refreshCallback) {
  const theme = SOURCE_THEMES[pkg.source];

  while (true) {
    showPackageDetails(pkg);
    console.log();

    const response = await prompts({
      type: 'select',
      name: 'action',
      message: `Choose an action for ${theme.color(pkg.name)}:`,
      choices: [
        { title: '🔄  Update', value: 'update', description: 'Upgrades the package to the latest version' },
        { title: '🗑️  Uninstall (Delete)', value: 'delete', description: 'Safely removes the package from the system' },
        { title: '⬅️  Back', value: 'back', description: 'Returns to the main package list' }
      ]
    });

    if (!response.action || response.action === 'back') {
      break;
    }

    if (response.action === 'update') {
      // 1. Confirm Update
      const confirm = await prompts({
        type: 'confirm',
        name: 'value',
        message: `Are you sure you want to update ${theme.color(pkg.name)}?`,
        initial: true
      });

      if (confirm.value) {
        console.clear();
        console.log(chalk.bold(`🔄 Updating ${pkg.name}...\n`));

        let success = false;
        if (pkg.source === 'apt') {
          console.log(chalk.gray(`Command: sudo apt install --only-upgrade ${pkg.id}`));
          success = await runInteractiveCommand('sudo', ['apt', 'install', '--only-upgrade', pkg.id]);
        } else if (pkg.source === 'snap') {
          console.log(chalk.gray(`Command: sudo snap refresh ${pkg.id}`));
          success = await runInteractiveCommand('sudo', ['snap', 'refresh', pkg.id]);
        } else if (pkg.source === 'flatpak') {
          console.log(chalk.gray(`Command: flatpak update -y ${pkg.id}`));
          success = await runInteractiveCommand('flatpak', ['update', '-y', pkg.id]);
        } else if (pkg.source === 'npm') {
          console.log(chalk.gray(`Command: npm install -g ${pkg.id}@latest`));
          success = await runInteractiveCommand('npm', ['install', '-g', `${pkg.id}@latest`]);
        } else if (pkg.source === 'pip') {
          console.log(chalk.gray(`Command: pip3 install --upgrade --user ${pkg.id}`));
          success = await runInteractiveCommand('pip3', ['install', '--upgrade', '--user', pkg.id]);
        }

        if (success) {
          console.log(chalk.green(`\n✓ ${pkg.name} successfully updated!`));
        } else {
          console.log(chalk.red(`\n✗ Failed to update ${pkg.name}.`));
        }

        await prompts({
          type: 'text',
          name: 'pressEnter',
          message: '\nPress Enter to continue...'
        });

        // Trigger parent refresh & break to main list
        await refreshCallback();
        break;
      }
    }

    if (response.action === 'delete') {
      // 2. Confirm Deletion
      const confirm = await prompts({
        type: 'confirm',
        name: 'value',
        message: chalk.red.bold(`⚠️  Are you sure you want to completely uninstall ${pkg.name}?`),
        initial: false
      });

      if (confirm.value) {
        console.clear();
        console.log(chalk.bold.red(`🗑️ Uninstalling ${pkg.name}...\n`));

        let success = false;
        if (pkg.source === 'apt') {
          console.log(chalk.gray(`Command: sudo apt purge ${pkg.id}`));
          success = await runInteractiveCommand('sudo', ['apt', 'purge', pkg.id]);
        } else if (pkg.source === 'snap') {
          console.log(chalk.gray(`Command: sudo snap remove ${pkg.id}`));
          success = await runInteractiveCommand('sudo', ['snap', 'remove', pkg.id]);
        } else if (pkg.source === 'flatpak') {
          console.log(chalk.gray(`Command: flatpak uninstall -y ${pkg.id}`));
          success = await runInteractiveCommand('flatpak', ['uninstall', '-y', pkg.id]);
        } else if (pkg.source === 'npm') {
          console.log(chalk.gray(`Command: npm uninstall -g ${pkg.id}`));
          success = await runInteractiveCommand('npm', ['uninstall', '-g', pkg.id]);
        } else if (pkg.source === 'pip') {
          console.log(chalk.gray(`Command: pip3 uninstall -y ${pkg.id}`));
          success = await runInteractiveCommand('pip3', ['uninstall', '-y', pkg.id]);
        }

        if (success) {
          console.log(chalk.green(`\n✓ ${pkg.name} successfully uninstalled!`));
        } else {
          console.log(chalk.red(`\n✗ Failed to uninstall ${pkg.name}.`));
        }

        await prompts({
          type: 'text',
          name: 'pressEnter',
          message: '\nPress Enter to continue...'
        });

        // Trigger parent refresh & break to main list
        await refreshCallback();
        break;
      }
    }
  }
}

/**
 * Main application loop
 */
async function main() {
  console.clear();
  console.log(chalk.bold.cyan('╔══════════════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('║                      OMNIPKG DASHBOARD                   ║'));
  console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════╝'));
  console.log();

  // Validate and cache sudo credentials at startup so user only enters password once
  console.log(chalk.yellow('🔑 Validating administrator privileges (sudo)...'));
  await runInteractiveCommand('sudo', ['-v']);
  console.clear();

  console.log(chalk.bold.cyan('╔══════════════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('║                      OMNIPKG DASHBOARD                   ║'));
  console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════╝'));
  console.log();

  let packages = await scanAllPackages();

  const refreshList = async () => {
    packages = await scanAllPackages();
  };

  while (true) {
    if (packages.length === 0) {
      console.log(chalk.yellow('\nNo user-installed packages found or all packages were filtered.'));
      const response = await prompts({
        type: 'select',
        name: 'action',
        message: 'What would you like to do?',
        choices: [
          { title: '🔄  Rescan', value: 'rescan' },
          { title: '❌  Exit', value: 'exit' }
        ]
      });

      if (!response.action || response.action === 'exit') break;
      await refreshList();
      continue;
    }

    // 1. Calculate maximum lengths for professional tabular grid alignment
    let maxNameLen = 0;
    let maxSizeLen = 0;

    for (const pkg of packages) {
      if (pkg.name.length > maxNameLen) maxNameLen = pkg.name.length;
      const sStr = pkg.sizeGB ? formatGB(pkg.sizeGB) : '—';
      if (sStr.length > maxSizeLen) maxSizeLen = sStr.length;
    }

    // Add safe padding boundaries
    maxNameLen = Math.max(15, maxNameLen);
    maxSizeLen = Math.max(8, maxSizeLen);

    // Convert package list to prompt choices
    const choices = packages.map((pkg) => {
      const theme = SOURCE_THEMES[pkg.source];
      
      // Pad fields to align vertically in columns
      const paddedName = pkg.name.padEnd(maxNameLen);
      const sizeStr = pkg.sizeGB ? formatGB(pkg.sizeGB) : '—';
      const paddedSize = sizeStr.padEnd(maxSizeLen);
      const desc = pkg.description || '';

      const sep = chalk.gray(' │ ');

      // Title: Icon + Name + Sep + Size + Sep + Description
      const title = `${theme.icon}  ${theme.color.bold(paddedName)}${sep}${chalk.cyan(paddedSize)}${sep}${chalk.gray(desc)}`;

      return {
        title,
        value: pkg
      };
    });

    // Add Exit option at the top or bottom
    choices.push({
      title: chalk.red.bold('❌  Exit'),
      value: 'exit'
    });

    // Dynamically calculate limit based on terminal rows
    // Since each package item in prompts list occupies exactly 1 line, we can utilize almost the entire height
    const terminalRows = process.stdout.rows || 30;
    const dynamicLimit = Math.max(15, terminalRows - 6);

    console.log();
    const selection = await prompts({
      type: 'autocomplete',
      name: 'pkg',
      message: 'Search or select the application to manage:',
      choices: choices,
      limit: dynamicLimit,
      suggest: (input, choices) => {
        return Promise.resolve(
          choices.filter(choice => 
            choice.title.toLowerCase().includes(input.toLowerCase())
          )
        );
      }
    });

    if (!selection.pkg || selection.pkg === 'exit') {
      console.log(chalk.cyan('\nApplication terminated. Have a great day!'));
      break;
    }

    // Open actions menu for selected package
    await handlePackageAction(selection.pkg, refreshList);
  }
}

// Run application
main();
