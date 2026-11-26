/**
 * Triggers a direct browser file download for a given URL and filename.
 * Leverages Supabase Storage's ?download parameter when applicable.
 * Falls back to Blob fetch and final window.open if CORS or errors occur.
 * 
 * @param {string} fileUrl The URL of the file to download.
 * @param {string} fileName The desired name for the downloaded file.
 */
export async function triggerDownload(fileUrl, fileName) {
  if (!fileUrl) return;

  try {
    // Clean file name
    let cleanName = fileName || "";
    if (!cleanName && fileUrl.includes("/")) {
      cleanName = fileUrl.split("/").pop().split("?")[0];
    }
    cleanName = cleanName || "download";

    // 1. Check if it's a Supabase storage URL (contains "/storage/v1/object/public/")
    // If it is, append `?download=` to instruct Supabase to serve with Content-Disposition: attachment.
    if (fileUrl.includes("/storage/v1/object/public/")) {
      const downloadUrl = fileUrl + (fileUrl.includes("?") ? "&" : "?") + "download=" + encodeURIComponent(cleanName);
      
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = cleanName;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // 2. Fetch-blob method for non-Supabase URLs to avoid opening in tab
    const res = await fetch(fileUrl);
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
  } catch (err) {
    console.error("Direct download failed, falling back to opening URL:", err);
    // Ultimate fallback: open in a new tab
    window.open(fileUrl, "_blank", "noopener,noreferrer");
  }
}

/**
 * Uploads a file to Supabase Storage and returns its public URL.
 * 
 * @param {File} fileObj The browser File object.
 * @param {object} supabase Supabase client instance.
 * @param {string} bucket Bucket name (default: "class-materials").
 * @returns {Promise<string>} The public URL of the uploaded file.
 */
export async function uploadFile(fileObj, supabase, bucket = "class-materials") {
  if (!fileObj || typeof fileObj === "string") return fileObj || "";

  const name = fileObj.name || "file";
  const lastDot = name.lastIndexOf(".");
  const fileExt = lastDot > 0 ? name.slice(lastDot + 1) : "";
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 15);
  const fileName = fileExt
    ? `${uniqueId}_${Date.now()}.${fileExt}`
    : `${uniqueId}_${Date.now()}`;

  const { error: uploadErr } = await supabase.storage
    .from(bucket)
    .upload(fileName, fileObj);
  if (uploadErr) throw uploadErr;

  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(fileName);

  return publicUrl;
}

/**
 * Formats byte count into a human-readable file size string.
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Uploads all pending File objects in an attachments list concurrently.
 * Existing uploaded items and web links are preserved untouched.
 *
 * @param {Array} attachments
 * @param {object} supabase
 * @param {{ onProgress?: ({ completed: number, total: number }) => void, bucket?: string }} [options]
 * @returns {Promise<Array>}
 */
export async function uploadAttachments(
  attachments = [],
  supabase,
  { onProgress, bucket = "class-materials" } = {}
) {
  const list = Array.isArray(attachments) ? attachments : [];
  const pendingIndices = [];

  list.forEach((att, index) => {
    if (att && att.type !== "link" && !att.url && att.file && typeof att.file !== "string") {
      pendingIndices.push(index);
    }
  });

  const total = pendingIndices.length;
  if (total === 0) return list;

  let completed = 0;
  onProgress?.({ completed: 0, total });

  const results = [...list];
  await Promise.all(
    pendingIndices.map(async (index) => {
      const att = list[index];
      const url = await uploadFile(att.file, supabase, bucket);
      results[index] = {
        ...att,
        url,
        file: null,
        name: att.name || att.file.name,
        size: att.size ?? att.file.size,
        type: "upload",
      };
      completed += 1;
      onProgress?.({ completed, total });
    })
  );

  return results;
}

/**
 * Strips UI-only fields and returns clean [{ name, url, type }] objects for database storage.
 *
 * @param {Array} attachments
 * @returns {Array<{ name: string, url: string, type: string }>}
 */
export function serializeAttachments(attachments = []) {
  return (Array.isArray(attachments) ? attachments : [])
    .filter((att) => att && typeof att.url === "string" && att.url.trim() !== "")
    .map((att) => {
      const url = att.url.trim();
      return {
        name: att.name || "Attachment",
        url,
        type: att.type || (url.includes("/storage/v1/object/public/") ? "upload" : "link"),
      };
    });
}

/**
 * Combines direct exam attachments and all attachments from linked resources
 * (supporting both linked_resources array and legacy resource_type/resource_id).
 *
 * @param {object} exam
 * @param {{ notes?: Array, assignments?: Array, labReports?: Array, files?: Array }} resources
 * @returns {{ attachments: Array, fileUrl: string, resourceTitle: string }}
 */
export function resolveExamAttachments(
  exam,
  { notes = [], assignments = [], labReports = [], files = [] } = {}
) {
  const combined = [];
  const seenUrls = new Set();

  const pushUnique = (att) => {
    if (!att || typeof att.url !== "string" || !att.url.trim()) return;
    const url = att.url.trim();
    if (seenUrls.has(url)) return;
    seenUrls.add(url);
    combined.push({
      name: att.name || "Attachment",
      url,
      type: att.type || (url.includes("/storage/v1/object/public/") ? "upload" : "link"),
    });
  };

  if (Array.isArray(exam?.attachments)) {
    exam.attachments.forEach(pushUnique);
  }

  const linked =
    Array.isArray(exam?.linked_resources) && exam.linked_resources.length > 0
      ? exam.linked_resources
      : exam?.resource_type && exam.resource_type !== "none" && exam?.resource_id
      ? [{ type: exam.resource_type, id: exam.resource_id }]
      : [];

  let firstResourceTitle = "";

  linked.forEach((ref) => {
    if (!ref || !ref.type || ref.id == null) return;
    const refId = Number(ref.id);
    let match = null;
    let fallbackName = "";

    if (ref.type === "note") {
      match = notes.find((n) => Number(n.id) === refId);
      fallbackName = match?.title || "";
    } else if (ref.type === "assignment") {
      match = assignments.find((a) => Number(a.id) === refId);
      fallbackName = match?.title || "";
    } else if (ref.type === "lab_report") {
      match = labReports.find((l) => Number(l.id) === refId);
      fallbackName = match?.title || "";
    } else if (ref.type === "file") {
      match = files.find((f) => Number(f.id) === refId);
      fallbackName = match?.name || "";
    }

    if (!match) return;
    if (!firstResourceTitle && fallbackName) firstResourceTitle = fallbackName;

    if (Array.isArray(match.attachments) && match.attachments.length > 0) {
      match.attachments.forEach((att) => pushUnique(att));
    } else {
      const legacyUrl = match.url || match.file_url;
      if (legacyUrl) {
        pushUnique({
          name: fallbackName || "Attachment",
          url: legacyUrl,
          type: legacyUrl.includes("/storage/v1/object/public/") ? "upload" : "link",
        });
      }
    }
  });

  return {
    attachments: combined,
    fileUrl: combined[0]?.url || "",
    resourceTitle: firstResourceTitle || exam?.title || "",
  };
}

