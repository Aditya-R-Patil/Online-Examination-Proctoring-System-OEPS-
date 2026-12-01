import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import {
  runCodingSample,
  saveCodingDraft,
  submitCodingQuestion,
  getCodingSubmission
} from '../../services/studentService';
import {
  Play,
  Send,
  Code2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Check,
  RefreshCw,
  Terminal,
  ShieldCheck,
  Award
} from 'lucide-react';

const DEFAULT_STARTER_CODE = {
  python: `# Write your Python 3 solution below
import sys

def solve():
    input_data = sys.stdin.read().strip()
    if not input_data:
        return
    # Process input_data and print the result
    print(input_data)

if __name__ == '__main__':
    solve()
`,
  java: `// Write your Java 17 solution below
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        if (scanner.hasNextLine()) {
            String line = scanner.nextLine();
            System.out.println(line);
        }
    }
}
`,
  cpp: `// Write your C++ 17 solution below
#include <iostream>
#include <string>
using namespace std;

int main() {
    string line;
    if (getline(cin, line)) {
        cout << line << endl;
    }
    return 0;
}
`
};

export const CodingEditorArea = ({ question, examId, initialDraft = '', onAnswerSaved }) => {
  const codingDetails = question.coding_details || {};
  const allowedLangs = Array.isArray(codingDetails.allowed_languages) && codingDetails.allowed_languages.length > 0
    ? codingDetails.allowed_languages
    : ['python', 'java', 'cpp'];

  const [language, setLanguage] = useState(allowedLangs[0] || 'python');
  const [code, setCode] = useState(initialDraft || DEFAULT_STARTER_CODE[allowedLangs[0]] || '');
  const [autosaveStatus, setAutosaveStatus] = useState('saved'); // 'saved', 'saving', 'unsaved'
  const [activeTab, setActiveTab] = useState('sample_tests'); // 'sample_tests', 'submission'

  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [dockerError, setDockerError] = useState(null);

  const autosaveTimerRef = useRef(null);
  const isInitialMount = useRef(true);

  // Sync draft code if question changes
  useEffect(() => {
    if (initialDraft) {
      setCode(initialDraft);
    } else {
      setCode(DEFAULT_STARTER_CODE[language] || '');
    }
    setRunResult(null);
    setDockerError(null);
    // Fetch latest submission status if any
    getCodingSubmission(examId, question.id)
      .then((data) => {
        if (data?.submission) {
          setSubmissionResult(data.submission);
        }
      })
      .catch(() => {});
  }, [question.id, examId]);

  // Handle Language Switch
  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
    // If code is default starter code of previous language, replace with new starter
    const isPreviousDefault = Object.values(DEFAULT_STARTER_CODE).some((c) => c.trim() === code.trim());
    if (isPreviousDefault || !code.trim()) {
      setCode(DEFAULT_STARTER_CODE[newLang] || '');
    }
  };

  // Debounced Autosave
  const handleCodeChange = (newCode) => {
    setCode(newCode || '');
    setAutosaveStatus('unsaved');
    if (onAnswerSaved) {
      onAnswerSaved(question.id, newCode || '');
    }

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(async () => {
      setAutosaveStatus('saving');
      try {
        await saveCodingDraft(examId, question.id, { code_content: newCode || '' });
        setAutosaveStatus('saved');
      } catch (err) {
        setAutosaveStatus('unsaved');
      }
    }, 1500);
  };

  // Run Code against Sample Test Cases
  const handleRunCode = async () => {
    setIsRunning(true);
    setDockerError(null);
    setActiveTab('sample_tests');
    try {
      const data = await runCodingSample(examId, question.id, {
        language,
        source_code: code
      });
      setRunResult(data);
    } catch (err) {
      if (err.response?.status === 503 || err.response?.data?.error === 'DockerUnavailable') {
        setDockerError(
          err.response?.data?.message ||
            'Docker execution engine is unavailable. Please ensure Docker Desktop is started.'
        );
      } else {
        setDockerError(err.response?.data?.message || 'Failed to execute code sample.');
      }
    } finally {
      setIsRunning(false);
    }
  };

  // Submit Code for Official Evaluation
  const handleSubmitCode = async () => {
    setIsSubmitting(true);
    setDockerError(null);
    setActiveTab('submission');
    try {
      const data = await submitCodingQuestion(examId, question.id, {
        language,
        source_code: code
      });
      setSubmissionResult(data);
      if (onAnswerSaved) {
        onAnswerSaved(question.id, code);
      }
    } catch (err) {
      if (err.response?.status === 503 || err.response?.data?.error === 'DockerUnavailable') {
        setDockerError(
          err.response?.data?.message ||
            'Docker execution engine is unavailable on the evaluation server.'
        );
      } else {
        setDockerError(err.response?.data?.message || 'Failed to evaluate coding submission.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const getMonacoLang = (l) => {
    if (l === 'python') return 'python';
    if (l === 'java') return 'java';
    if (l === 'cpp') return 'cpp';
    return 'plaintext';
  };

  return (
    <div className="space-y-6">
      {/* Top Problem Description Box */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-indigo-50 text-[#7655D9] rounded-lg">
              <Code2 className="w-4 h-4" />
            </span>
            <h3 className="text-base font-bold text-slate-800">{question.question_text}</h3>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
              {question.marks} Marks
            </span>
            {codingDetails.time_limit_ms && (
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>{codingDetails.time_limit_ms}ms</span>
              </span>
            )}
          </div>
        </div>

        {/* Statement */}
        <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed font-sans">
          {codingDetails.problem_statement || question.question_text}
        </p>

        {/* Constraints */}
        {codingDetails.constraints && (
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600 space-y-1">
            <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">Constraints</span>
            <pre className="font-mono text-slate-600 whitespace-pre-wrap">{codingDetails.constraints}</pre>
          </div>
        )}

        {/* Sample Inputs/Outputs */}
        {(codingDetails.sample_input || codingDetails.sample_output) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {codingDetails.sample_input && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">Sample Input</span>
                <pre className="font-mono text-slate-800 whitespace-pre-wrap bg-white p-2 rounded-lg border border-slate-200">
                  {codingDetails.sample_input}
                </pre>
              </div>
            )}
            {codingDetails.sample_output && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">Sample Output</span>
                <pre className="font-mono text-slate-800 whitespace-pre-wrap bg-white p-2 rounded-lg border border-slate-200">
                  {codingDetails.sample_output}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Code Editor & Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden space-y-0">
        {/* Editor Toolbar */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/75 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Language:</label>
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
            >
              {allowedLangs.map((lang) => (
                <option key={lang} value={lang}>
                  {lang === 'python' ? 'Python 3' : lang === 'java' ? 'Java 17' : 'C++ 17'}
                </option>
              ))}
            </select>

            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              {autosaveStatus === 'saving' ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin text-indigo-500" />
                  <span>Autosaving draft...</span>
                </>
              ) : autosaveStatus === 'saved' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>Draft saved</span>
                </>
              ) : (
                <span className="text-amber-600 font-medium">• Unsaved changes</span>
              )}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleRunCode}
              disabled={isRunning || isSubmitting}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
              title="Test code against public sample test cases"
            >
              {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-indigo-600" />}
              <span>{isRunning ? 'Running...' : 'Run Code'}</span>
            </button>

            <button
              type="button"
              onClick={handleSubmitCode}
              disabled={isRunning || isSubmitting}
              className="px-4 py-1.5 bg-[#241044] hover:bg-[#1a0c33] text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
              title="Officially evaluate against all test cases"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-indigo-300" />}
              <span>{isSubmitting ? 'Evaluating...' : 'Submit Code'}</span>
            </button>
          </div>
        </div>

        {/* Monaco Editor Canvas */}
        <div className="h-80 w-full border-b border-slate-100">
          <Editor
            height="100%"
            language={getMonacoLang(language)}
            value={code}
            onChange={handleCodeChange}
            theme="vs-light"
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4,
              wordWrap: 'on'
            }}
          />
        </div>

        {/* Docker Unavailable Warning */}
        {dockerError && (
          <div className="p-4 bg-amber-50 border-t border-amber-200 text-xs text-amber-800 flex items-start space-x-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Sandbox Execution Notice</span>
              <p className="mt-0.5 leading-relaxed">{dockerError}</p>
            </div>
          </div>
        )}

        {/* Tabs for Test Cases & Results */}
        <div className="p-5 space-y-3 bg-slate-50/50">
          <div className="flex items-center space-x-3 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('sample_tests')}
              className={`text-xs font-bold pb-1 transition flex items-center gap-1.5 ${
                activeTab === 'sample_tests'
                  ? 'border-b-2 border-[#7655D9] text-[#241044]'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Sample Test Results</span>
              {runResult && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    runResult.status === 'passed' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                  }`}
                >
                  {runResult.test_cases_passed}/{runResult.test_cases_total}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('submission')}
              className={`text-xs font-bold pb-1 transition flex items-center gap-1.5 ${
                activeTab === 'submission'
                  ? 'border-b-2 border-[#7655D9] text-[#241044]'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Official Submission</span>
              {submissionResult && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-purple-100 text-[#241044]">
                  {submissionResult.score} Marks
                </span>
              )}
            </button>
          </div>

          {/* Tab 1: Sample Tests Output */}
          {activeTab === 'sample_tests' && (
            <div className="space-y-3">
              {isRunning ? (
                <div className="p-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#7655D9]" />
                  <span>Executing inside isolated Docker sandbox...</span>
                </div>
              ) : runResult ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          runResult.status === 'passed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {runResult.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-slate-500">
                        Passed {runResult.test_cases_passed} of {runResult.test_cases_total} sample test cases
                      </span>
                    </div>
                    {runResult.execution_time_ms !== undefined && (
                      <span className="text-xs text-slate-400 font-mono">
                        {runResult.execution_time_ms} ms
                      </span>
                    )}
                  </div>

                  {runResult.error_message && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-mono whitespace-pre-wrap">
                      {runResult.error_message}
                    </div>
                  )}

                  {/* Test case tiles */}
                  <div className="space-y-2">
                    {runResult.results?.map((r, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-xl border text-xs space-y-1.5 bg-white ${
                          r.status === 'passed' ? 'border-emerald-200' : 'border-red-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700">Sample Case #{i + 1}</span>
                          <span
                            className={`font-bold flex items-center gap-1 ${
                              r.status === 'passed' ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {r.status === 'passed' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            <span>{r.status.toUpperCase()}</span>
                          </span>
                        </div>
                        {r.actual_output && (
                          <div className="mt-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Your Output:</span>
                            <pre className="p-2 bg-slate-50 rounded border border-slate-100 font-mono text-slate-800 text-[11px] whitespace-pre-wrap">
                              {r.actual_output}
                            </pre>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  Click <strong>Run Code</strong> to test your solution against sample inputs.
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Official Submission Outcome */}
          {activeTab === 'submission' && (
            <div className="space-y-3">
              {isSubmitting ? (
                <div className="p-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#7655D9]" />
                  <span>Evaluating hidden test cases in secure sandbox...</span>
                </div>
              ) : submissionResult ? (
                <div className="space-y-3">
                  <div className="p-4 bg-purple-50 border border-purple-100 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-purple-900 block">Evaluation Completed</span>
                      <p className="text-xs text-purple-700">
                        Score awarded: <strong className="text-sm font-extrabold text-[#241044]">{submissionResult.score}</strong> / {question.marks} Marks
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                        submissionResult.status === 'passed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {submissionResult.status?.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Tests Passed</span>
                      <span className="text-base font-bold text-slate-800">
                        {submissionResult.test_cases_passed} / {submissionResult.test_cases_total}
                      </span>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Execution Time</span>
                      <span className="text-base font-bold text-slate-800 font-mono">
                        {submissionResult.execution_time_ms || 0} ms
                      </span>
                    </div>
                  </div>

                  {submissionResult.error_message && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-mono whitespace-pre-wrap">
                      {submissionResult.error_message}
                    </div>
                  )}

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                    <span>Hidden test case contents remain confidential for academic integrity.</span>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  Click <strong>Submit Code</strong> to evaluate against all public and hidden test cases.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CodingEditorArea;
