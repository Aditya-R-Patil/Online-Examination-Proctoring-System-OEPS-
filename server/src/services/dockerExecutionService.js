const { spawn, execFile } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// Server-enforced limits
const TIMELIMIT_DEFAULTS = {
  python: { run: 3000 },
  java: { compile: 10000, run: 4000 },
  cpp: { compile: 10000, run: 3000 }
};

const MAX_SOURCE_LENGTH = 64 * 1024; // 64 KB
const MAX_INPUT_LENGTH = 1024 * 1024; // 1 MB
const MAX_CONCURRENT_CONTAINERS = 5;

let activeContainerCount = 0;
const waitingQueue = [];

function acquireExecutionSlot() {
  return new Promise((resolve) => {
    if (activeContainerCount < MAX_CONCURRENT_CONTAINERS) {
      activeContainerCount++;
      return resolve();
    }
    waitingQueue.push(resolve);
  });
}

function releaseExecutionSlot() {
  activeContainerCount--;
  if (waitingQueue.length > 0) {
    const next = waitingQueue.shift();
    activeContainerCount++;
    next();
  }
}

/**
 * Check whether Docker is available and responsive
 */
async function checkDockerAvailability() {
  return new Promise((resolve) => {
    const child = execFile('docker', ['info'], { timeout: 3000 }, (err, stdout, stderr) => {
      if (err || child.exitCode !== 0) {
        return resolve({
          available: false,
          reason: stderr || err?.message || 'Docker daemon not running'
        });
      }
      return resolve({ available: true, info: stdout });
    });
  });
}

/**
 * Output Normalization Policy:
 * 1. Convert Windows CRLF (\r\n) to LF (\n).
 * 2. Trim trailing spaces on each line.
 * 3. Trim trailing empty lines.
 */
function normalizeOutput(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/**
 * Helper to run a command with timeout and return stdout, stderr, exitCode
 */
function runProcess(cmd, args, { input = '', timeout = 5000, cwd = undefined } = {}) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const child = spawn(cmd, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeout);

    if (input) {
      child.stdin.write(input);
    }
    child.stdin.end();

    child.stdout.on('data', (data) => {
      stdout += data.toString();
      if (stdout.length > 512 * 1024) {
        child.kill('SIGKILL'); // Prevent memory flood
      }
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
      if (stderr.length > 128 * 1024) {
        child.kill('SIGKILL');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: stderr || err.message,
        exitCode: 1,
        timedOut,
        executionTimeMs: Date.now() - startTime
      });
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode,
        timedOut,
        executionTimeMs: Date.now() - startTime
      });
    });
  });
}

/**
 * Kill and remove Docker container safely
 */
async function cleanupContainer(containerName) {
  try {
    await runProcess('docker', ['rm', '-f', containerName], { timeout: 3000 });
  } catch (err) {
    // Ignore cleanup errors
  }
}

/**
 * Execute student code inside an isolated Docker sandbox container
 */
async function executeCodeInSandbox({
  language,
  sourceCode,
  inputData = '',
  timeLimitMs = null,
  memoryLimitMb = 256
}) {
  // 1. Validate inputs
  const lang = (language || '').toLowerCase().trim();
  if (!['python', 'java', 'cpp'].includes(lang)) {
    return {
      status: 'compilation_error',
      actual_output: '',
      execution_time_ms: 0,
      memory_used_kb: 0,
      error_message: `Unsupported language: '${language}'. Supported languages: python, java, cpp.`
    };
  }

  if (!sourceCode || typeof sourceCode !== 'string' || sourceCode.trim().length === 0) {
    return {
      status: 'compilation_error',
      actual_output: '',
      execution_time_ms: 0,
      memory_used_kb: 0,
      error_message: 'Source code cannot be empty.'
    };
  }

  if (sourceCode.length > MAX_SOURCE_LENGTH) {
    return {
      status: 'compilation_error',
      actual_output: '',
      execution_time_ms: 0,
      memory_used_kb: 0,
      error_message: `Source code exceeds maximum allowed size (${MAX_SOURCE_LENGTH / 1024} KB).`
    };
  }

  const safeInput = String(inputData || '');
  if (safeInput.length > MAX_INPUT_LENGTH) {
    return {
      status: 'runtime_error',
      actual_output: '',
      execution_time_ms: 0,
      memory_used_kb: 0,
      error_message: `Input data exceeds maximum allowed size (${MAX_INPUT_LENGTH / 1024} KB).`
    };
  }

  // 2. Verify Docker is available
  const dockerCheck = await checkDockerAvailability();
  if (!dockerCheck.available) {
    return {
      status: 'docker_unavailable',
      actual_output: '',
      execution_time_ms: 0,
      memory_used_kb: 0,
      error_message:
        'Docker engine is unavailable on the evaluation server. Code execution cannot proceed without a secure sandbox environment.'
    };
  }

  await acquireExecutionSlot();

  const tempDir = path.join(os.tmpdir(), `oeps_${lang}_${crypto.randomUUID()}`);
  const containerName = `oeps_run_${crypto.randomUUID().replace(/-/g, '')}`;

  try {
    await fs.mkdir(tempDir, { recursive: true });

    let sourceFilename;
    let runCommand;
    let compileCommand = null;
    let compileTimeout = 10000;
    let runTimeout = timeLimitMs ? Math.min(timeLimitMs, TIMELIMIT_DEFAULTS[lang].run) : TIMELIMIT_DEFAULTS[lang].run;

    if (lang === 'python') {
      sourceFilename = 'main.py';
      runCommand = ['python3', '/sandbox/main.py'];
    } else if (lang === 'java') {
      sourceFilename = 'Main.java';
      compileCommand = ['javac', '-d', '/sandbox', '/sandbox/Main.java'];
      runCommand = ['java', '-cp', '/sandbox', 'Main'];
      compileTimeout = TIMELIMIT_DEFAULTS.java.compile;
    } else if (lang === 'cpp') {
      sourceFilename = 'main.cpp';
      compileCommand = ['g++', '-O2', '-o', '/sandbox/main', '/sandbox/main.cpp'];
      runCommand = ['/sandbox/main'];
      compileTimeout = TIMELIMIT_DEFAULTS.cpp.compile;
    }

    const hostSourcePath = path.join(tempDir, sourceFilename);
    await fs.writeFile(hostSourcePath, sourceCode, 'utf8');

    // Docker image: use prebuilt unified runner
    const imageName = 'oeps-runner:latest';

    // Base Docker security restrictions:
    // --network none, --memory=256m, --memory-swap=256m, --cpus=0.5, --pids-limit=64,
    // --cap-drop ALL, --security-opt no-new-privileges, non-root user, read-only root, safe tmpfs
    const dockerSecurityArgs = [
      '--name',
      containerName,
      '--network',
      'none',
      `--memory=${memoryLimitMb}m`,
      `--memory-swap=${memoryLimitMb}m`,
      '--cpus=0.5',
      '--pids-limit=64',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--user',
      '1001:1001',
      '--read-only',
      '--tmpfs',
      '/tmp:rw,exec,nosuid,size=64m',
      '-v',
      `${tempDir}:/sandbox:rw`,
      '-w',
      '/tmp'
    ];

    // Step A: Compilation (if compiled language)
    if (compileCommand) {
      const compileArgs = ['run', ...dockerSecurityArgs, imageName, ...compileCommand];
      const compileRes = await runProcess('docker', compileArgs, { timeout: compileTimeout });
      await cleanupContainer(containerName);

      if (compileRes.timedOut) {
        return {
          status: 'time_limit_exceeded',
          actual_output: '',
          execution_time_ms: compileRes.executionTimeMs,
          memory_used_kb: 0,
          error_message: `Compilation timed out after ${compileTimeout} ms.`
        };
      }

      if (compileRes.exitCode !== 0) {
        return {
          status: 'compilation_error',
          actual_output: '',
          execution_time_ms: compileRes.executionTimeMs,
          memory_used_kb: 0,
          error_message: (compileRes.stderr || compileRes.stdout || 'Compilation failed').trim()
        };
      }
    }

    // Step B: Execution
    const execArgs = ['run', '-i', ...dockerSecurityArgs, imageName, ...runCommand];
    const execRes = await runProcess('docker', execArgs, {
      input: safeInput,
      timeout: runTimeout + 1500 // slight buffer for docker init
    });

    await cleanupContainer(containerName);

    if (execRes.timedOut) {
      return {
        status: 'time_limit_exceeded',
        actual_output: '',
        execution_time_ms: runTimeout,
        memory_used_kb: 0,
        error_message: `Execution timed out after ${runTimeout} ms.`
      };
    }

    if (execRes.exitCode !== 0) {
      return {
        status: 'runtime_error',
        actual_output: execRes.stdout.trim(),
        execution_time_ms: execRes.executionTimeMs,
        memory_used_kb: 0,
        error_message: (execRes.stderr || 'Non-zero process exit code').trim()
      };
    }

    return {
      status: 'passed',
      actual_output: execRes.stdout,
      execution_time_ms: execRes.executionTimeMs,
      memory_used_kb: 0,
      error_message: null
    };
  } finally {
    await cleanupContainer(containerName);
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (err) {
      // Ignore directory cleanup error
    }
    releaseExecutionSlot();
  }
}

/**
 * Batch Evaluation Helper for Test Cases (Public or Hidden)
 */
async function evaluateSubmissionAgainstTestCases({
  language,
  sourceCode,
  testCases,
  timeLimitMs = null,
  memoryLimitMb = 256
}) {
  if (!Array.isArray(testCases) || testCases.length === 0) {
    return {
      status: 'passed',
      test_cases_passed: 0,
      test_cases_total: 0,
      score_percentage: 100,
      results: []
    };
  }

  // Pre-validate language
  const lang = (language || '').toLowerCase().trim();
  if (!['python', 'java', 'cpp'].includes(lang)) {
    return {
      status: 'compilation_error',
      test_cases_passed: 0,
      test_cases_total: testCases.length,
      score_percentage: 0,
      error_message: `Unsupported language: '${language}'.`,
      results: testCases.map((tc) => ({
        test_case_id: tc.id,
        status: 'compilation_error',
        actual_output: '',
        execution_time_ms: 0
      }))
    };
  }

  // Quick Docker availability check
  const dockerCheck = await checkDockerAvailability();
  if (!dockerCheck.available) {
    return {
      status: 'docker_unavailable',
      test_cases_passed: 0,
      test_cases_total: testCases.length,
      score_percentage: 0,
      error_message:
        'Docker engine is unavailable on the evaluation server. Code execution cannot proceed without a secure sandbox environment.',
      results: []
    };
  }

  const results = [];
  let passedCount = 0;
  let overallStatus = 'passed';
  let firstErrorMessage = null;
  let totalExecutionTime = 0;

  for (const tc of testCases) {
    const execRes = await executeCodeInSandbox({
      language,
      sourceCode,
      inputData: tc.input_data,
      timeLimitMs,
      memoryLimitMb
    });

    totalExecutionTime += execRes.execution_time_ms;

    if (execRes.status === 'docker_unavailable') {
      return {
        status: 'docker_unavailable',
        test_cases_passed: 0,
        test_cases_total: testCases.length,
        score_percentage: 0,
        error_message: execRes.error_message,
        results: []
      };
    }

    if (execRes.status === 'compilation_error') {
      // Compilation error fails all test cases immediately
      return {
        status: 'compilation_error',
        test_cases_passed: 0,
        test_cases_total: testCases.length,
        score_percentage: 0,
        error_message: execRes.error_message,
        execution_time_ms: totalExecutionTime,
        results: testCases.map((item) => ({
          test_case_id: item.id,
          status: 'compilation_error',
          actual_output: '',
          execution_time_ms: 0
        }))
      };
    }

    if (execRes.status === 'time_limit_exceeded') {
      overallStatus = overallStatus === 'passed' ? 'time_limit_exceeded' : overallStatus;
      if (!firstErrorMessage) firstErrorMessage = execRes.error_message;
      results.push({
        test_case_id: tc.id,
        status: 'time_limit_exceeded',
        actual_output: '',
        execution_time_ms: execRes.execution_time_ms
      });
      continue;
    }

    if (execRes.status === 'runtime_error') {
      overallStatus = overallStatus === 'passed' ? 'runtime_error' : overallStatus;
      if (!firstErrorMessage) firstErrorMessage = execRes.error_message;
      results.push({
        test_case_id: tc.id,
        status: 'runtime_error',
        actual_output: execRes.actual_output,
        execution_time_ms: execRes.execution_time_ms
      });
      continue;
    }

    // Compare normalized output
    const normActual = normalizeOutput(execRes.actual_output);
    const normExpected = normalizeOutput(tc.expected_output);

    if (normActual === normExpected) {
      passedCount++;
      results.push({
        test_case_id: tc.id,
        status: 'passed',
        actual_output: execRes.actual_output,
        execution_time_ms: execRes.execution_time_ms
      });
    } else {
      if (overallStatus === 'passed') overallStatus = 'failed';
      results.push({
        test_case_id: tc.id,
        status: 'failed',
        actual_output: execRes.actual_output,
        execution_time_ms: execRes.execution_time_ms
      });
    }
  }

  const scorePercentage =
    testCases.length > 0 ? Math.round(((passedCount / testCases.length) * 100) * 100) / 100 : 0;

  return {
    status: overallStatus,
    test_cases_passed: passedCount,
    test_cases_total: testCases.length,
    score_percentage: scorePercentage,
    error_message: firstErrorMessage,
    execution_time_ms: totalExecutionTime,
    results
  };
}

module.exports = {
  checkDockerAvailability,
  normalizeOutput,
  executeCodeInSandbox,
  evaluateSubmissionAgainstTestCases,
  TIMELIMIT_DEFAULTS,
  MAX_SOURCE_LENGTH,
  MAX_INPUT_LENGTH
};
