"use client";

import { useState, useEffect, useMemo } from "react";
import { useSubjectColors } from "@/lib/SubjectContext";
import { createClient } from "@/lib/supabase/client";
import AdminCrudPage from "@/components/admin/AdminCrudPage";
import { FolderOpen } from "lucide-react";
import { serializeAttachments, formatFileSize } from "@/lib/download";

const extMap = {
  pdf: "pdf",
  doc: "doc",
  docx: "doc",
  xls: "doc",
  xlsx: "doc",
  txt: "doc",
  pptx: "pptx",
  ppt: "pptx",
  zip: "zip",
  rar: "zip",
  tar: "zip",
  "7z": "zip",
  c: "code",
  cpp: "code",
  java: "code",
  js: "code",
  ts: "code",
  py: "code",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
};

function getFileType(fileObj, urlStr, isNote = false) {
  let ext = "";
  if (fileObj && typeof fileObj !== "string") {
    ext = fileObj.name.split(".").pop();
  } else if (urlStr) {
    try {
      const urlPath = new URL(urlStr).pathname;
      ext = urlPath.split(".").pop();
    } catch {
      const cleanPath = urlStr.split("?")[0];
      ext = cleanPath.split(".").pop();
    }
  }
  
  if (!ext) return isNote ? "link" : "pdf";
  
  const mapped = extMap[ext.toLowerCase()];
  if (mapped) return mapped;
  
  return isNote ? "link" : "pdf";
}

export default function AdminFilesPage() {
  const { subjects, getSubject, isLoading: subjectsLoading } = useSubjectColors();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function loadFiles() {
      try {
        const { data: dbFiles, error } = await supabase
          .from("files")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;

        setData(
          (dbFiles || []).map((f) => ({
            id: f.id,
            name: f.name,
            subjectId: f.subject_id,
            type: f.type,
            size: f.size,
            uploadedBy: f.uploaded_by,
            url: f.url,
            attachments: f.attachments || [],
            date: new Date(f.created_at).toISOString().split("T")[0],
          }))
        );
      } catch (err) {
        console.error("Error loading files:", err);
      } finally {
        setLoading(false);
      }
    }

    loadFiles();
  }, []);

  const subjectOptions = useMemo(() => {
    return subjects.map((s) => ({ value: s.id, label: s.code }));
  }, [subjects]);

  const columns = useMemo(() => [
    { key: "name", label: "File Name" },
    {
      key: "subjectId",
      label: "Subject",
      render: (item) => {
        const s = getSubject(item.subjectId);
        return s ? s.code : item.subjectId;
      },
    },
    {
      key: "type",
      label: "Type",
      render: (item) => item.type?.toUpperCase(),
    },
    { key: "size", label: "Size" },
    {
      key: "attachments",
      label: "Attachments",
      render: (item) => {
        const count = (item.attachments || []).length;
        return (
          <span className="text-xs text-zinc-500 dark:text-zinc-500 font-medium">
            {count} {count === 1 ? "file" : "files"}
          </span>
        );
      },
    },
    { key: "uploadedBy", label: "Uploaded By" },
  ], [getSubject]);

  const fields = useMemo(() => [
    { key: "name", label: "File Display Name", type: "text", required: true, placeholder: "e.g. Midterm Syllabus" },
    { key: "subjectId", label: "Subject", type: "select", required: true, options: subjectOptions },
    { key: "size", label: "Size (Optional)", type: "text", placeholder: "Auto-calculated if blank" },
    { key: "uploadedBy", label: "Uploaded By", type: "text", required: true, placeholder: "Name or email" },
    { key: "attachments", label: "Attachments", type: "attachments", required: true },
  ], [subjectOptions]);

  const handleAdd = async (formData) => {
    const rawAttachments = formData.attachments || [];
    const finalAttachments = serializeAttachments(rawAttachments);

    if (finalAttachments.length === 0) {
      throw new Error("Please add at least one attachment.");
    }

    const totalBytes = rawAttachments.reduce(
      (sum, att) => sum + (att?.size || att?.file?.size || 0),
      0
    );
    const finalFileUrl = finalAttachments[0].url;
    const fileType = getFileType(null, finalFileUrl, false);
    const fileSize = formData.size || (totalBytes > 0 ? formatFileSize(totalBytes) : "—");

    const { data: inserted, error } = await supabase
      .from("files")
      .insert([{
        name: formData.name,
        subject_id: formData.subjectId,
        type: fileType,
        size: fileSize,
        uploaded_by: formData.uploadedBy,
        url: finalFileUrl,
        attachments: finalAttachments,
      }])
      .select()
      .single();

    if (error) throw error;

    setData((prev) => [
      {
        id: inserted.id,
        name: inserted.name,
        subjectId: inserted.subject_id,
        type: inserted.type,
        size: inserted.size,
        uploadedBy: inserted.uploaded_by,
        url: inserted.url,
        attachments: inserted.attachments || [],
        date: new Date(inserted.created_at).toISOString().split("T")[0],
      },
      ...prev,
    ]);
  };

  const handleUpdate = async (formData) => {
    const rawAttachments = formData.attachments || [];
    const finalAttachments = serializeAttachments(rawAttachments);

    if (finalAttachments.length === 0) {
      throw new Error("Please add at least one attachment.");
    }

    const totalBytes = rawAttachments.reduce(
      (sum, att) => sum + (att?.size || att?.file?.size || 0),
      0
    );
    const finalFileUrl = finalAttachments[0].url;
    const fileType = getFileType(null, finalFileUrl, false);
    const fileSize = formData.size || (totalBytes > 0 ? formatFileSize(totalBytes) : "—");

    const { data: updated, error } = await supabase
      .from("files")
      .update({
        name: formData.name,
        subject_id: formData.subjectId,
        type: fileType,
        size: fileSize,
        uploaded_by: formData.uploadedBy,
        url: finalFileUrl,
        attachments: finalAttachments,
      })
      .eq("id", formData.id)
      .select()
      .single();

    if (error) throw error;

    setData((prev) =>
      prev.map((f) =>
        f.id === formData.id
          ? {
              id: updated.id,
              name: updated.name,
              subjectId: updated.subject_id,
              type: updated.type,
              size: updated.size,
              uploadedBy: updated.uploaded_by,
              url: updated.url,
              attachments: updated.attachments || [],
              date: new Date(updated.created_at).toISOString().split("T")[0],
            }
          : f
      )
    );
  };

  const handleDelete = async (item) => {
    try {
      // Delete record in files table
      const { error } = await supabase.from("files").delete().eq("id", item.id);
      if (error) throw error;

      // Note: Optionally we could delete the object in Supabase storage as well
      // but since storage is public and URLs are simple, keeping them is standard.

      setData((prev) => prev.filter((f) => f.id !== item.id));
    } catch (err) {
      alert(err.message || "Failed to delete file");
    }
  };

  if (loading || subjectsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <AdminCrudPage
      title="File"
      icon={FolderOpen}
      iconColor="bg-cyan-100 dark:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
      columns={columns}
      fields={fields}
      data={data}
      searchKeys={["name", "uploadedBy"]}
      onAdd={handleAdd}
      onUpdate={handleUpdate}
      onDelete={handleDelete}
    />
  );
}
