/// <reference lib="webworker" />
import { ParseError, parseXmlBlob, parseZipBlob, type ErrorCode, type Progress } from './pipeline';
import type { WrappedData } from '../types/health';

export type WorkerRequest = { file: File };
export type WorkerResponse =
  | { type: 'progress'; progress: Progress }
  | { type: 'done'; data: WrappedData }
  | { type: 'error'; code: ErrorCode };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const file = ev.data.file;
  const post = (m: WorkerResponse) => ctx.postMessage(m);
  try {
    const opts = { fileName: file.name, onProgress: (progress: Progress) => post({ type: 'progress', progress }) };
    const isXml = /\.xml$/i.test(file.name);
    const data = isXml ? await parseXmlBlob(file, opts) : await parseZipBlob(file, opts);
    post({ type: 'done', data });
  } catch (e) {
    const code: ErrorCode = e instanceof ParseError ? e.code : 'corrupt-zip';
    post({ type: 'error', code });
  }
};
