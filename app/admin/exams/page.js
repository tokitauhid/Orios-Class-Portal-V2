"use client";

import { useState, useEffect, useMemo } from "react";
import { useSubjectColors } from "@/lib/SubjectContext";
import { createClient } from "@/lib/supabase/client";
import AdminDataTable from "@/components/admin/AdminDataTable";
import AttachmentsField from "@/components/admin/AttachmentsField";
import { uploadAttachments, serializeAttachments } from "@/lib/download";
import { BookOpen, X, Plus, Loader2, AlertCircle } from "lucide-react";

const resourceTypeLabels = {
  note: "Note",
  assignment: "Assignment",
  lab_report: "Lab Report",
  file: "File",
};

export default function AdminExamsPage() {
  const { subjects, getSubject, isLoading: subjectsLoading } = useSubjectColors();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form options data
  const [notes, setNotes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [labReports, setLabReports] = useState([]);
  const [files, setFiles] = useState([]);

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examDate, setExamDate] = useState("");
  const [resourceType, setResourceType] = useState("note");
  const [selectedResourceId, setSelectedResourceId] = useState("");
  const [linkedResources, setLinkedResources] = useState([]);
  const [attachments, setAttachments] = useState([]);

  // Async submit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savePhase, setSavePhase] = useState("");
  const [uploadProgress, setUploadProgress] = useState({ completed: 0, total: 0 });
  const [submitError, setSubmitError] = useState("");

  const supabase = createClient();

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

  // Load all required data
  async function loadData() {
    try {
      setLoading(true);
      const [examsRes, notesRes, assignRes, labsRes, filesRes] = await Promise.all([
        supabase.from("exams").select("*").order("exam_date", { ascending: true }),
        supabase.from("notes").select("id, title, subject_id, url"),
        supabase.from("assignments").select("id, title, subject_id, file_url"),
        supabase.from("lab_reports").select("id, title, lab_number, subject_id, file_url"),
        supabase.from("files").select("id, name, subject_id, url"),
      ]);

      if (examsRes.error) throw examsRes.error;

      setNotes(notesRes.data || []);
      setAssignments(assignRes.data || []);
      setLabReports(labsRes.data || []);
      setFiles(filesRes.data || []);

      setData(examsRes.data || []);
    } catch (err) {
      console.error("Error loading exams data:", err);
      alert("Failed to load exams data: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Filtered resource options based on selected subjectId and resourceType
  const resourceOptions = useMemo(() => {
    if (!resourceType || resourceType === "none") return [];

    let rawList = [];
    if (resourceType === "note") {
      rawList = notes.map((n) => ({ id: n.id, title: n.title, subject_id: n.subject_id }));
    } else if (resourceType === "assignment") {
      rawList = assignments.map((a) => ({ id: a.id, title: a.title, subject_id: a.subject_id }));
    } else if (resourceType === "lab_report") {
      rawList = labReports.map((l) => ({ id: l.id, title: `Lab ${l.lab_number}: ${l.title}`, subject_id: l.subject_id }));
    } else if (resourceType === "file") {
      rawList = files.map((f) => ({ id: f.id, title: f.name, subject_id: f.subject_id }));
    }

    // Filter by subject if chosen
    if (subjectId) {
      rawList = rawList.filter((item) => item.subject_id === subjectId);
    }

    return rawList.map((item) => {
      const subjectObj = getSubject(item.subject_id);
      const subjectCode = subjectObj ? subjectObj.code : item.subject_id;
      return {
        value: String(item.id),
        label: `[${subjectCode}] ${item.title}`,
      };
    });
  }, [resourceType, subjectId, notes, assignments, labReports, files, getSubject]);

  function resolveResourceLabel(ref) {
    const idNum = Number(ref.id);
    if (ref.type === "note") {
      return notes.find((n) => n.id === idNum)?.title || `Note #${ref.id}`;
    }
    if (ref.type === "assignment") {
      return assignments.find((a) => a.id === idNum)?.title || `Assignment #${ref.id}`;
    }
    if (ref.type === "lab_report") {
      const lab = labReports.find((l) => l.id === idNum);
      return lab ? `Lab ${lab.lab_number}: ${lab.title}` : `Lab Report #${ref.id}`;
    }
    if (ref.type === "file") {
      return files.find((f) => f.id === idNum)?.name || `File #${ref.id}`;
    }
    return `Resource #${ref.id}`;
  }

  function handleAddLinkedResource() {
    if (isSubmitting || !selectedResourceId || resourceType === "none") return;
    const idNum = parseInt(selectedResourceId, 10);
    if (Number.isNaN(idNum)) return;

    const alreadyExists = linkedResources.some(
      (r) => r.type === resourceType && Number(r.id) === idNum
    );
    if (!alreadyExists) {
      setLinkedResources((prev) => [...prev, { type: resourceType, id: idNum }]);
    }
    setSelectedResourceId("");
  }

  function handleRemoveLinkedResource(index) {
    if (isSubmitting) return;
    setLinkedResources((prev) => prev.filter((_, i) => i !== index));
  }

  // Open drawer for Add Mode
  function handleOpenAdd() {
    setEditingItem(null);
    setTitle("");
    setDescription("");
    setSubjectId(subjects[0]?.id || "");
    // Default to today at current hour
    const now = new Date();
    now.setMinutes(0, 0, 0);
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localISOTime = new Date(now - tzOffset).toISOString().slice(0, 16);
    setExamDate(localISOTime);
    setResourceType("note");
    setSelectedResourceId("");
    setLinkedResources([]);
    setAttachments([]);
    setSubmitError("");
    setSavePhase("");
    setUploadProgress({ completed: 0, total: 0 });
    setIsDrawerOpen(true);
  }

  // Open drawer for Edit Mode
  function handleOpenEdit(item) {
    setEditingItem(item);
    setTitle(item.title);
    setDescription(item.description || "");
    setSubjectId(item.subject_id);

    // Format exam_date for datetime-local (YYYY-MM-DDTHH:MM)
    const dateObj = new Date(item.exam_date);
    const tzOffset = dateObj.getTimezoneOffset() * 60000;
    const localISOTime = new Date(dateObj - tzOffset).toISOString().slice(0, 16);
    setExamDate(localISOTime);

    const initialLinked =
      Array.isArray(item.linked_resources) && item.linked_resources.length > 0
        ? item.linked_resources
        : item.resource_type && item.resource_type !== "none" && item.resource_id
        ? [{ type: item.resource_type, id: item.resource_id }]
        : [];
    setLinkedResources(initialLinked);
    setResourceType("note");
    setSelectedResourceId("");
    setAttachments(Array.isArray(item.attachments) ? item.attachments : []);
    setSubmitError("");
    setSavePhase("");
    setUploadProgress({ completed: 0, total: 0 });
    setIsDrawerOpen(true);
  }

  // Handle Form Submit
  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;

    if (!title.trim() || !subjectId || !examDate) {
      setSubmitError("Please fill in all required fields.");
      return;
    }

    setSubmitError("");
    setIsSubmitting(true);

    try {
      let currentAttachments = attachments;
      const hasPendingFiles = currentAttachments.some(
        (att) => att && att.type !== "link" && !att.url && att.file && typeof att.file !== "string"
      );

      if (hasPendingFiles) {
        setSavePhase("uploading");
        currentAttachments = await uploadAttachments(currentAttachments, supabase, {
          onProgress: (progress) => setUploadProgress(progress),
        });
        setAttachments(currentAttachments);
      }

      setSavePhase("saving");
      const finalAttachments = serializeAttachments(currentAttachments);

      const payload = {
        title,
        description: description || null,
        subject_id: subjectId,
        exam_date: new Date(examDate).toISOString(),
        resource_type: linkedResources[0]?.type || "none",
        resource_id: linkedResources[0]?.id || null,
        linked_resources: linkedResources,
        attachments: finalAttachments,
      };

      if (editingItem) {
        // Update
        const { data: updated, error } = await supabase
          .from("exams")
          .update(payload)
          .eq("id", editingItem.id)
          .select()
          .single();

        if (error) throw error;
        setData((prev) => prev.map((item) => (item.id === editingItem.id ? updated : item)));
      } else {
        // Create
        const { data: inserted, error } = await supabase
          .from("exams")
          .insert([payload])
          .select()
          .single();

        if (error) throw error;
        setData((prev) => [...prev, inserted]);
      }
      setIsDrawerOpen(false);
    } catch (err) {
      setSubmitError(err?.message || "Failed to save exam. Please try again.");
    } finally {
      setIsSubmitting(false);
      setSavePhase("");
    }
  }

  // Delete Item
  async function handleDelete(item) {
    try {
      const { error } = await supabase.from("exams").delete().eq("id", item.id);
      if (error) throw error;
      setData(prev => prev.filter(e => e.id !== item.id));
    } catch (err) {
      alert("Error deleting exam: " + err.message);
    }
  }

  // Table Columns config
  const columns = useMemo(() => [
    { key: "title", label: "Title" },
    {
      key: "subject_id",
      label: "Subject",
      render: (item) => {
        const s = getSubject(item.subject_id);
        return s ? s.code : item.subject_id;
      },
    },
    {
      key: "exam_date",
      label: "Exam Date",
      render: (item) => {
        return new Date(item.exam_date).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
      },
    },
    {
      key: "resource_type",
      label: "Materials",
      render: (item) => {
        const linkedCount =
          Array.isArray(item.linked_resources) && item.linked_resources.length > 0
            ? item.linked_resources.length
            : item.resource_type && item.resource_type !== "none" && item.resource_id
            ? 1
            : 0;
        const fileCount = Array.isArray(item.attachments) ? item.attachments.length : 0;
        const parts = [];
        if (linkedCount > 0) parts.push(`${linkedCount} ${linkedCount === 1 ? "resource" : "resources"}`);
        if (fileCount > 0) parts.push(`${fileCount} ${fileCount === 1 ? "file" : "files"}`);
        return parts.length > 0 ? parts.join(", ") : "None";
      },
    },
  ], [getSubject]);

  const subjectOptions = useMemo(() => {
    return subjects.map((s) => ({ value: s.id, label: s.code }));
  }, [subjects]);

  if (loading || subjectsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <BookOpen size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Exam Schedule
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-0.5">
              Manage student exam dates and link study materials
            </p>
          </div>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm"
        >
          <Plus size={16} strokeWidth={2.5} />
          Add Exam
        </button>
      </div>

      {/* Data Table */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800/60 rounded-2xl overflow-hidden shadow-sm">
        <AdminDataTable
          columns={columns}
          data={data}
          searchKeys={["title", "description"]}
          onEdit={handleOpenEdit}
          onDelete={handleDelete}
        />
      </div>

      {/* Drawer Overlay */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => {
            if (!isSubmitting) setIsDrawerOpen(false);
          }}
        />
      )}

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 bottom-0 z-[75] w-full max-w-md flex flex-col bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800/60 shadow-2xl transition-transform duration-300 ease-out ${
          isDrawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 h-14 border-b border-zinc-200 dark:border-zinc-800/60 shrink-0">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {editingItem ? "Edit Exam" : "Add Exam"}
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setIsDrawerOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <X size={18} />
          </button>
        </div>

        <form id="exam-drawer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Midterm Examination"
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief exam syllabus or instructions"
              rows={3}
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150 resize-none"
            />
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Subject <span className="text-red-500">*</span>
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150"
            >
              {subjectOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Exam Date */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Date & Time <span className="text-red-500">*</span>
            </label>
            <input
              type="datetime-local"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150"
            />
          </div>

          {/* Link Study Resources (Optional, Multiple) */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Link Study Resources (Optional)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-2">
              <select
                value={resourceType}
                disabled={isSubmitting}
                onChange={(e) => {
                  setResourceType(e.target.value);
                  setSelectedResourceId("");
                }}
                className="px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150 disabled:opacity-60"
              >
                <option value="note">Notes</option>
                <option value="assignment">Assignments</option>
                <option value="lab_report">Lab Reports</option>
                <option value="file">Files</option>
              </select>

              <select
                value={selectedResourceId}
                disabled={isSubmitting}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="min-w-0 px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all duration-150 disabled:opacity-60"
              >
                <option value="">Select resource...</option>
                {resourceOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <button
                type="button"
                disabled={isSubmitting || !selectedResourceId}
                onClick={handleAddLinkedResource}
                className="px-3 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 disabled:pointer-events-none"
              >
                Add
              </button>
            </div>

            {resourceOptions.length === 0 && (
              <p className="text-[10px] text-amber-600 dark:text-amber-500">
                No records of this type match the selected subject.
              </p>
            )}

            {linkedResources.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {linkedResources.map((ref, idx) => (
                  <span
                    key={`${ref.type}-${ref.id}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-xs text-indigo-800 dark:text-indigo-200 max-w-full"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 shrink-0">
                      {resourceTypeLabels[ref.type] || ref.type}
                    </span>
                    <span className="truncate">{resolveResourceLabel(ref)}</span>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleRemoveLinkedResource(idx)}
                      aria-label="Remove linked resource"
                      className="text-indigo-500 hover:text-red-500 p-0.5 rounded transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Direct Attachments */}
          <AttachmentsField
            value={attachments}
            onChange={setAttachments}
            disabled={isSubmitting}
            label="Attachments (Optional)"
          />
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
                    style={{
                      width: `${
                        savePhase === "saving"
                          ? 95
                          : Math.max(
                              10,
                              Math.round(
                                (uploadProgress.completed / Math.max(uploadProgress.total, 1)) * 85
                              )
                            )
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="px-5 py-3 flex items-center gap-2 border-t border-zinc-200 dark:border-zinc-800/60 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setIsDrawerOpen(false)}
            className="flex-1 px-4 py-2 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-semibold rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="exam-drawer-form"
            disabled={isSubmitting}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors shadow-sm disabled:opacity-60 disabled:pointer-events-none"
          >
            {isSubmitting && <Loader2 size={14} className="animate-spin" />}
            {isSubmitting
              ? savePhase === "uploading"
                ? `Uploading ${uploadProgress.completed}/${uploadProgress.total}...`
                : "Saving..."
              : editingItem
              ? "Save Changes"
              : "Create Schedule"}
          </button>
        </div>
      </div>
    </div>
  );
}
