import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { Blob as NodeBlob } from "node:buffer";

// jsdom's Blob wrapper loses internal bytes under structuredClone in fake-indexeddb.
// Node's built-in Blob is natively structured-cloneable and implements arrayBuffer().
globalThis.Blob = NodeBlob as unknown as typeof Blob;
