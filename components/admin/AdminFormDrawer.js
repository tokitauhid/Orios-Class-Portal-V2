"use client";

import { useState, useEffect } from "react";
import { X, Upload, Loader2, AlertCircle } from "lucide-react";
import AttachmentsField from "@/components/admin/AttachmentsField";
import { createClient } from "@/lib/supabase/client";
import { uploadAttachments } from "@/lib/download";

/**
 * Universal slide-in form drawer for admin CRUD.
 *
 * Props:
 *  - isOpen: boolean
 *  - onClose: () => void
 *  - onSubmit: (formData) => void | Promise<void>
 *  - title: string
 *  - fields: [{ key, label, type, options?, placeholder?, required? }]
 *    types: "text", "textarea", "select", "date", "number", "file", "attachments", "toggle", "multi-select"
 *  - initialData: object | null (null = add mode, object = edit mode)
 */
export default function AdminFormDrawer({ isOpen, onClose, onSubmit, title, fields = [], initialData = null }) {
  const [formData, setFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savePhase, setSavePhase] = useState("");
  const [uploadProgress, setUploadProgress] = useState({ completed: 0, total: 0 });
  const [submitError, setSubmitError] = useState("");
  const isEditing = !!initialData;

  // Initialize form data when drawer opens
  useEffect(() => {
    if (isOpen) {
      setIsSubmitting(false);
      setSavePhase("");
      setUploadProgress({ completed: 0, total: 0 });
      setSubmitError("");
      if (initialData) {
        setFormData({ ...initialData });
      } else {
        // Set defaults
        const defaults = {};
        fields.forEach((f) => {
          if (f.type === "toggle") defaults[f.key] = false;
          else if (f.type === "multi-select" || f.type === "attachments") defaults[f.key] = [];
          else defaults[f.key] = f.defaultValue ?? "";
        });
        setFormData(defaults);
      }
    }
  }, [isOpen, initialData, fields]);

  // Prevent body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  // Warn user before closing tab/window mid-upload or mid-save
  useEffect(() => {
    if (!isSubmitting) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isSubmitting]);

  function handleChange(key, value) {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;

    // Validate required attachments fields before starting any uploads
    for (const field of fields) {
      if (field.type === "attachments" && field.required) {
        const list = Array.isArray(formData[field.key]) ? formData[field.key] : [];
        const hasValidItem = list.some(
          (att) => att && ((att.file && typeof att.file !== "string") || (typeof att.url === "string" && att.url.trim() !== ""))
        );
        if (!hasValidItem) {
          setSubmitError("Please add at least one attachment.");
          return;
        }
      }
    }

    setSubmitError("");
    setIsSubmitting(true);

    try {
      const resolvedFormData = { ...formData };
      const attachmentFields = fields.filter((f) => f.type === "attachments");

      if (attachmentFields.length > 0) {
        const supabase = createClient();
        for (const field of attachmentFields) {
          const list = Array.isArray(resolvedFormData[field.key]) ? resolvedFormData[field.key] : [];
          const hasPendingFiles = list.some(
            (att) => att && att.type !== "link" && !att.url && att.file && typeof att.file !== "string"
          );
          if (hasPendingFiles) {
            setSavePhase("uploading");
            const uploadedList = await uploadAttachments(list, supabase, {
              onProgress: (progress) => setUploadProgress(progress),
            });
            resolvedFormData[field.key] = uploadedList;
            setFormData((prev) => ({ ...prev, [field.key]: uploadedList }));
          }
        }
      }

      setSavePhase("saving");
      await onSubmit(resolvedFormData);
      onClose();
    } catch (err) {
      setSubmitError(err?.message || "Failed to save. Please try again.");
    } finally {
      setIsSubmitting(false);
      setSavePhase("");
    }
  }

  function handleMultiSelectToggle(key, value) {
    setFormData((prev) => {
      const arr = prev[key] || [];
      if (arr.includes(value)) {
        return { ...prev, [key]: arr.filter((v) => v !== value) };
      }
      return { ...prev, [key]: [...arr, value] };
    });
  }

  const progressPercent =
    savePhase === "saving"
      ? 95
      : savePhase === "uploading"
      ? Math.max(10, Math.round((uploadProgress.completed / Math.max(uploadProgress.total, 1)) * 85))
      : 0;

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 z-[70] bg-black/40 transition-opacity duration-300 ${
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 bottom-0 z-[75] w-full max-w-md flex flex-col bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800/60 shadow-2xl transition-transform duration-300 ease-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-14 border-b border-zinc-200 dark:border-zinc-800/60 shrink-0">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {isEditing ? `Edit ${title}` : `Add ${title}`}
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form id="admin-drawer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {fields.map((field) => (
            <div key={field.key}>
              {field.type !== "attachments" && (
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  {field.label}
                  {field.required && <span className="text-red-500 ml-0.5">*</span>}
                </label>
              )}

              {field.type === "textarea" ? (
                <textarea
                  value={formData[field.key] || ""}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  placeholder={field.placeholder || ""}
                  required={field.required}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 dark:focus:border-indigo-400 transition-all duration-150 resize-none"
                />
              ) : field.type === "select" ? (
                <select
                  value={formData[field.key] || ""}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  required={field.required}
                  className="w-full px-3 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 dark:focus:border-indigo-400 transition-all duration-150"
                >
                  <option value="">Select...</option>
                  {(field.options || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "multi-select" ? (
                <div className="flex flex-wrap gap-1.5">
                  {(field.options || []).map((opt) => {
                    const selected = (formData[field.key] || []).includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleMultiSelectToggle(field.key, opt.value)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-150 ${
                          selected
                            ? "bg-indigo-600 dark:bg-indigo-500 text-white"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700/60 hover:border-zinc-300 dark:hover:border-zinc-600"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ) : field.type === "toggle" ? (
                <button
                  type="button"
                  onClick={() => handleChange(field.key, !formData[field.key])}
                  className={`w-10 h-[22px] rounded-full flex items-center px-0.5 transition-colors duration-200 ${
                    formData[field.key] ? "bg-indigo-500" : "bg-zinc-300 dark:bg-zinc-700"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    formData[field.key] ? "translate-x-[18px]" : "translate-x-0"
                  }`} />
                </button>
              ) : field.type === "file" ? (
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500 dark:text-zinc-500 hover:border-indigo-400 dark:hover:border-indigo-500 cursor-pointer transition-colors">
                    <Upload size={14} />
                    <span>{formData[field.key] ? "File selected" : "Choose file"}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleChange(field.key, file);
                      }}
                    />
                  </label>
                  {formData[field.key] && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-500 truncate max-w-[150px]">
                      {formData[field.key]?.name || formData[field.key]}
                    </span>
                  )}
                </div>
              ) : field.type === "attachments" ? (
                <AttachmentsField
                  value={formData[field.key] || []}
                  onChange={(next) => handleChange(field.key, next)}
                  disabled={isSubmitting}
                  label={field.label}
                  required={field.required}
                />
              ) : (
                <input
                  type={field.type || "text"}
                  value={formData[field.key] || ""}
                  onChange={(e) => handleChange(field.key, field.type === "number" ? Number(e.target.value) : e.target.value)}
                  placeholder={field.placeholder || ""}
                  required={field.required}
                  className="w-full px-3 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 dark:focus:border-indigo-400 transition-all duration-150"
                />
              )}
            </div>
          ))}
        </form>

        {/* Inline Error & Progress Strip */}
        {(submitError || isSubmitting) && (
          <div className="px-5 py-2.5 border-t border-zinc-200 dark:border-zinc-800/60 bg-zinc-50/80 dark:bg-zinc-900/80 space-y-2 shrink-0">
            {submitError && (
              <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg px-3 py-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}
            {isSubmitting && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  <span className="flex items-center gap-1.5">
                    <Loader2 size={13} className="animate-spin text-indigo-600 dark:text-indigo-400" />
                    {savePhase === "uploading"
                      ? `Uploading ${uploadProgress.completed} of ${uploadProgress.total} files...`
                      : "Saving to database..."}
                  </span>
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    Please wait
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300 ${
                      savePhase === "saving" ? "animate-pulse" : ""
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800/60 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="admin-drawer-form"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors shadow-sm disabled:opacity-60 disabled:pointer-events-none"
          >
            {isSubmitting && <Loader2 size={14} className="animate-spin" />}
            {isSubmitting
              ? savePhase === "uploading"
                ? `Uploading ${uploadProgress.completed}/${uploadProgress.total}...`
                : "Saving..."
              : isEditing
              ? "Save Changes"
              : "Add Item"}
          </button>
        </div>
      </div>
    </>
  );
}
