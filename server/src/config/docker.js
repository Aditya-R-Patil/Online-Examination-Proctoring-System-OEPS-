const { exec } = require('child_process');
const util = require('util');
const dotenv = require('dotenv');

dotenv.config();
const execAsync = util.promisify(exec);

const dockerConfig = {
  limits: {
    memory: process.env.DOCKER_MEMORY_LIMIT || '256m',
    cpus: process.env.DOCKER_CPU_LIMIT || '0.5',
    pidsLimit: parseInt(process.env.DOCKER_PID_LIMIT, 10) || 64,
    maxOutputBytes: parseInt(process.env.DOCKER_MAX_OUTPUT_BYTES, 10) || 16384
  },
  timeouts: {
    python: {
      execMs: parseInt(process.env.DOCKER_PYTHON_TIMEOUT_MS, 10) || 3000
    },
    java: {
      compileMs: parseInt(process.env.DOCKER_JAVA_COMPILE_TIMEOUT_MS, 10) || 10000,
      execMs: parseInt(process.env.DOCKER_JAVA_EXEC_TIMEOUT_MS, 10) || 4000
    },
    cpp: {
      compileMs: parseInt(process.env.DOCKER_CPP_COMPILE_TIMEOUT_MS, 10) || 10000,
      execMs: parseInt(process.env.DOCKER_CPP_EXEC_TIMEOUT_MS, 10) || 3000
    }
  },
  securityFlags: [
    '--network none',
    '--privileged=false',
    '--cap-drop ALL',
    '--security-opt=no-new-privileges:true',
    '--read-only',
    '--tmpfs /tmp:rw,noexec,nosuid,size=32m'
  ]
};

async function checkDockerStatus() {
  try {
    const { stdout } = await execAsync('docker --version');
    return {
      installed: true,
      version: stdout.trim(),
      message: 'Docker CLI is installed and configured.'
    };
  } catch (error) {
    return {
      installed: false,
      version: null,
      message: `Docker check failed: ${error.message}`
    };
  }
}

module.exports = {
  dockerConfig,
  checkDockerStatus
};
