"use client";

import { useState, useRef } from "react";
import { Upload, Link as LinkIcon, FileText, X, Plus } from "lucide-react";
import { formatFileSize } from "@/lib/download";

/**
 * Reusable drag-and-drop multi-file picker and web link manager for admin drawers.
 */
export default function AttachmentsField({
  value = [],
  onChange,
  disabled = false,
  label = "Attachments",
  required = false,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const items = Array.isArray(value) ? value : [];

  function addFiles(fileList) {
    if (disabled || !fileList || fileList.length === 0) return;
    const newItems = Array.from(fileList).map((file) => ({
      type: "upload",
      name: file.name,
      file,
      size: file.size,
      url: "",
    }));
    onChange([...items, ...newItems]);
  }

  function handleAddLink() {
    if (disabled) return;
    onChange([
      ...items,
      { type: "link", name: "", file: null, url: "" },
    ]);
  }

  function handleUpdateItem(index, key, val) {
    if (disabled) return;
    const next = [...items];
    next[index] = { ...next[index], [key]: val };
    onChange(next);
  }

  function handleRemoveItem(index) {
    if (disabled) return;
    const next = [...items];
    next.splice(index, 1);
    onChange(next);
  }

  function handleDragEnter(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isDragging) setIsDragging(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (!disabled && e.dataTransfer?.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  }

  function getDisplayFileName(att) {
    if (att.file?.name) return att.file.name;
    if (att.name) return att.name;
    if (att.url) {
      try {
        return decodeURIComponent(att.url.split("/").pop().split("?")[0]) || "File";
      } catch {
        return att.url.split("/").pop().split("?")[0] || "File";
      }
    }
    return "File";
  }

  return (
    <div className="space-y-2.5">
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        <button
          type="button"
          onClick={handleAddLink}
          disabled={disabled}
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 disabled:opacity-50 disabled:pointer-events-none"
        >
          <Plus size={12} />
          Add Link
        </button>
      </div>

      {/* Dropzone + Multi-file Browse */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
          disabled
            ? "opacity-60 pointer-events-none border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/20"
            : isDragging
            ? "cursor-pointer border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10"
            : "cursor-pointer border-zinc-300 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-800/30 hover:border-indigo-400 dark:hover:border-indigo-500"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              addFiles(e.target.files);
            }
            e.target.value = "";
          }}
        />
        <div className="flex flex-col items-center gap-1.5">
          <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Upload size={16} />
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Drag & drop files here, or{" "}
            <span className="font-semibold text-indigo-600 dark:text-indigo-400 group-hover:underline">
              browse files
            </span>
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
            Select multiple files at once
          </p>
        </div>
      </div>

      {/* Staged / Existing Attachments List */}
      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((att, index) => {
            if (att.type === "link") {
              return (
                <div
                  key={index}
                  className="p-2.5 border border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/70 dark:bg-zinc-900/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      <LinkIcon size={11} />
                      Web Link
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemoveItem(index)}
                      aria-label="Remove link"
                      className="text-red-500 hover:text-red-600 p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={att.name || ""}
                    disabled={disabled}
                    onChange={(e) => handleUpdateItem(index, "name", e.target.value)}
                    placeholder="Link label (e.g. Reference video)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors disabled:opacity-60"
                  />

                  <input
                    type="text"
                    value={att.url || ""}
                    disabled={disabled}
                    onChange={(e) => handleUpdateItem(index, "url", e.target.value)}
                    placeholder="https://..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors disabled:opacity-60"
                  />
                </div>
              );
            }

            const sizeLabel = formatFileSize(att.size || att.file?.size);
            return (
              <div
                key={index}
                className="flex items-center justify-between gap-2 px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/70 dark:bg-zinc-900/40"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <FileText
                    size={15}
                    className="text-indigo-500 dark:text-indigo-400 shrink-0"
                  />
                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {getDisplayFileName(att)}
                  </span>
                  {sizeLabel && (
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0">
                      ({sizeLabel})
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemoveItem(index)}
                  aria-label="Remove file"
                  className="text-red-500 hover:text-red-600 p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
