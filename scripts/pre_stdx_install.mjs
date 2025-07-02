import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SVG_ROOT = path.join(PROJECT_ROOT, 'svg');
const IS_WINDOWS = process.platform === 'win32';

// stdx configuration for download
const ARM64_ZIP_URL = 'https://gitcode.com/Cangjie/cangjie_stdx/releases/download/v1.1.3.1/cangjie-stdx-ohos-aarch64-1.1.3.1.zip';
const ARM64_ZIP_FILENAME = 'cangjie-stdx-ohos-aarch64-1.1.3.1.zip';
const ARM64_ZIP_TEMP_PATH = path.join(PROJECT_ROOT, ARM64_ZIP_FILENAME);

const X64_ZIP_URL = 'https://gitcode.com/Cangjie/cangjie_stdx/releases/download/v1.1.3.1/cangjie-stdx-ohos-x64-1.1.3.1.zip';
const X64_ZIP_FILENAME = 'cangjie-stdx-ohos-x64-1.1.3.1.zip';
const X64_ZIP_TEMP_PATH = path.join(PROJECT_ROOT, X64_ZIP_FILENAME);

const EXTRACT_PATH = path.join(SVG_ROOT, 'stdx_bin');
const ARM64_EXTRACT_PATH = path.join(EXTRACT_PATH, 'linux_ohos_aarch64_cjnative');
const X64_EXTRACT_PATH = path.join(EXTRACT_PATH, 'linux_ohos_x86_64_cjnative');

const ARCHITECTURES = [
    {
        label: 'ARM64',
        url: ARM64_ZIP_URL,
        zipPath: ARM64_ZIP_TEMP_PATH,
        extractPath: ARM64_EXTRACT_PATH
    },
    {
        label: 'X64',
        url: X64_ZIP_URL,
        zipPath: X64_ZIP_TEMP_PATH,
        extractPath: X64_EXTRACT_PATH
    }
];

function verifyZip(filePath, label) {
    let stats;
    try {
        stats = fs.statSync(filePath);
    } catch {
        throw new Error(`${label} ZIP file not found`);
    }
    if (!stats.isFile() || stats.size === 0) {
        throw new Error(`${label} ZIP file is empty, download failed`);
    }

    const header = Buffer.alloc(4);
    const fd = fs.openSync(filePath, 'r');
    try {
        if (fs.readSync(fd, header, 0, header.length, 0) !== header.length ||
            header[0] !== 0x50 || header[1] !== 0x4b ||
            header[2] !== 0x03 || header[3] !== 0x04) {
            throw new Error(`${label} download is not a valid ZIP file`);
        }
    } finally {
        fs.closeSync(fd);
    }
}

function isArchitectureInstalled(extractPath) {
    const requiredFiles = [
        path.join(extractPath, 'static', 'stdx', 'libstdx.a'),
        path.join(extractPath, 'dynamic', 'stdx', 'libstdx.so')
    ];
    return requiredFiles.every(filePath => {
        try {
            const stats = fs.statSync(filePath);
            return stats.isFile() && stats.size > 0;
        } catch {
            return false;
        }
    });
}

function removeDirectoryIfExists(directoryPath) {
    if (fs.existsSync(directoryPath)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
}

function extractWithTar(filePath) {
    try {
        execFileSync('tar', ['-tf', filePath], {
            stdio: 'ignore',
            cwd: PROJECT_ROOT
        });
    } catch {
        throw new Error('unzip is required: the available tar cannot read ZIP archives');
    }
    execFileSync('tar', ['-xf', filePath, '-C', EXTRACT_PATH], {
        stdio: 'inherit',
        cwd: PROJECT_ROOT
    });
}

function extractZip(filePath) {
    if (IS_WINDOWS) {
        extractWithTar(filePath);
        return;
    }

    try {
        execFileSync('unzip', ['-o', filePath, '-d', EXTRACT_PATH], {
            stdio: 'inherit',
            cwd: PROJECT_ROOT
        });
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.warn('unzip is not available, retrying with tar');
            extractWithTar(filePath);
            return;
        }
        if (error.status === 1 || error.code === 1) {
            console.warn('unzip completed with warnings, validating extracted files');
            return;
        }
        throw error;
    }
}

function downloadFile(url, filePath) {
    try {
        execFileSync('curl', [
            '--fail',
            '--location',
            '--retry', '3',
            '--connect-timeout', '15',
            '--max-time', '300',
            '--output', filePath,
            url
        ], {
            stdio: 'inherit',
            cwd: PROJECT_ROOT
        });
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw new Error('curl is required to download the stdx dependencies');
        }
        throw error;
    }
}

function removeIfExists(filePath) {
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
}

function installArchitecture(architecture) {
    if (isArchitectureInstalled(architecture.extractPath)) {
        console.log(`${architecture.label} version is already installed, skipping.`);
        return;
    }

    removeDirectoryIfExists(architecture.extractPath);
    console.log(`Downloading ${architecture.label} version...`);
    try {
        downloadFile(architecture.url, architecture.zipPath);
        verifyZip(architecture.zipPath, architecture.label);

        console.log(`Extracting ${architecture.label} version...`);
        extractZip(architecture.zipPath);
        if (!isArchitectureInstalled(architecture.extractPath)) {
            throw new Error(`${architecture.label} extraction is incomplete`);
        }
    } catch (error) {
        removeDirectoryIfExists(architecture.extractPath);
        throw error;
    } finally {
        removeIfExists(architecture.zipPath);
    }
}

const missingArchitectures = ARCHITECTURES.filter(
    architecture => !isArchitectureInstalled(architecture.extractPath)
);

if (missingArchitectures.length === 0) {
    console.log(`Directory ${EXTRACT_PATH} already contains both architectures, skipping.`);
} else {
    console.log(`Downloading required files...`);
    try {
        fs.mkdirSync(EXTRACT_PATH, { recursive: true });
        for (const architecture of missingArchitectures) {
            installArchitecture(architecture);
        }
        console.log(`All files downloaded and extracted successfully`);
    } catch (error) {
        console.error(`Download or extraction failed: ${error.message}`);
        removeIfExists(ARM64_ZIP_TEMP_PATH);
        removeIfExists(X64_ZIP_TEMP_PATH);
        process.exitCode = 1;
    }
}
