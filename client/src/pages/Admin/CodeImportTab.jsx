import { useMemo, useRef, useState } from "react";
import BulkActivityPanel from "./BulkActivityPanel.jsx";
import { Link } from "react-router-dom";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import { passageApi } from "../../services/passage.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { getErrorMessage } from "../../utils/format.js";
import { svgToSafeDataUrl } from "../../utils/sanitizeSvg.js";
import MathText from "../../components/common/MathText.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import ImageCropModal from "../../components/ui/ImageCropModal.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Button from "../../components/ui/Button.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  CheckCircleIcon,
  AlertTriangleIcon,
  ImageIcon,
  DownloadIcon,
  SparklesIcon,
  LayersIcon,
  CloseIcon,
} from "../../components/ui/Icons.jsx";
import {
  SAMPLE_QURIX_PACK,
  parseQurixCodePack,
  buildCodeItemPayload,
  buildPassagePayload,
  svgStringToPngFile,
  dataUrlToFile,
  makeAutoChapterPayload,
  makeAutoSubjectPayload,
} from "./codeImportSpec.js";

const STATUS_OPTIONS = [
  { value: "", label: "Use JSON status (Default)" },
  { value: "APPROVED", label: "Publish all now" },
  { value: "DRAFT", label: "Save all as Draft" },
  { value: "PENDING_REVIEW", label: "Send all to Review" },
];

const DUPLICATE_BADGE = {
  EXACT_DB: { label: "Exact Duplicate (DB)", cls: "bg-red-50 text-red-700 border-red-200" },
  EXACT_BATCH: { label: "Duplicate in File", cls: "bg-red-50 text-red-700 border-red-200" },
  PYQ_MATCH: { label: "Same PYQ + Options (DB)", cls: "bg-orange-50 text-orange-800 border-orange-200" },
  NEAR_DB: { label: "Near Duplicate (DB)", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  NEAR_BATCH: { label: "Near Duplicate in File", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  POSSIBLE_IMAGE_DUPLICATE: { label: "Possible Image Duplicate", cls: "bg-amber-50 text-amber-900 border-amber-300" },
  POSSIBLE_IMAGE_TEXT_DUPLICATE: { label: "Possible Image OCR Duplicate", cls: "bg-amber-50 text-amber-900 border-amber-300" },
};

const norm = (s = "") =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, "")
    .trim();

export default function CodeImportTab({
  subjects = [],
  exams = [],
  onNotice,
  onCatalogueChanged,
  onImported,
}) {
  const fileInputRef = useRef(null);
  const attachInputRef = useRef(null);

  const [rawCode, setRawCode] = useState(() => {
    try {
      return sessionStorage.getItem("qurix_code_pack_draft") || "";
    } catch {
      return "";
    }
  });
  const [packMeta, setPackMeta] = useState(null);
  const [passages, setPassages] = useState([]);
  const [items, setItems] = useState([]);
  const [parseError, setParseError] = useState("");
  const [checkingDupes, setCheckingDupes] = useState(false);

  const [autoCreateSyllabus, setAutoCreateSyllabus] = useState(false);
  const [updateDuplicates, setUpdateDuplicates] = useState(false);
  const [subjectChapters, setSubjectChapters] = useState({});
  const [chapterMappings, setChapterMappings] = useState({});
  const [statusOverride, setStatusOverride] = useState("");
  const [expandedSol, setExpandedSol] = useState({});

  // Graph attachment / cropping state for individual preview cards
  const [attachTargetIdx, setAttachTargetIdx] = useState(null);
  const [cropFile, setCropFile] = useState(null);

  // Batch upload state
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, saved: 0, failed: 0 });
  const [uploadActivity, setUploadActivity] = useState({ stepIndex: 0, subtitle: "", logs: [] });

  const stats = useMemo(() => {
    const total = items.length;
    const selected = items.filter((i) => i.selected).length;
    const dupes = items.filter((i) => i.duplicate?.isDuplicate).length;
    const graphsReady = items.filter(
      (i) => i.questionMedia?.svg || i.questionMedia?.base64 || i.questionMedia?.url || i.uploadedQuestionAsset
    ).length;
    const needsGraph = items.filter((i) => i.needsDiagram && !i.uploadedQuestionAsset).length;
    const invalid = items.filter((i) => i.errors.length > 0).length;
    return { total, selected, dupes, graphsReady, needsGraph, invalid };
  }, [items]);

  const chapterEntries = useMemo(() => {
    const map = new Map();
    const subjectById = new Map(subjects.map((s) => [s._id, s]));
    for (const it of items) {
      if (it.domain !== "ACADEMIC" || !it.matchedSubjectId || !it.chapterTitle) continue;
      const key = `${it.matchedSubjectId}|${norm(it.chapterTitle)}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          subjectId: it.matchedSubjectId,
          subjectName: subjectById.get(it.matchedSubjectId)?.name || it.subjectName || "Subject",
          chapterTitle: it.chapterTitle,
          classLevel: it.classLevel || "11",
          count: 0,
        });
      }
      map.get(key).count += 1;
    }
    for (const pSpec of passages) {
      if (!pSpec.matchedSubjectId || !pSpec.chapterTitle) continue;
      const key = `${pSpec.matchedSubjectId}|${norm(pSpec.chapterTitle)}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          subjectId: pSpec.matchedSubjectId,
          subjectName: subjectById.get(pSpec.matchedSubjectId)?.name || pSpec.subjectName || "Subject",
          chapterTitle: pSpec.chapterTitle,
          classLevel: pSpec.classLevel || "11",
          count: 0,
        });
      }
    }
    return Array.from(map.values());
  }, [items, passages, subjects]);

  const pendingChapterApprovals = useMemo(
    () => chapterEntries.filter((entry) => !chapterMappings[entry.key]?.chapterId),
    [chapterEntries, chapterMappings]
  );

  const hasPendingChapterApprovals = pendingChapterApprovals.length > 0;

  const runParseAndCheck = async (codeText) => {
    setParseError("");
    try {
      const parsed = parseQurixCodePack(codeText, { subjects, exams });
      setPackMeta({ title: parsed.title, schema: parsed.schema });
      setAutoCreateSyllabus(Boolean(parsed.autoCreateSyllabus));
      setPassages(parsed.passages || []);
      setItems(parsed.items);

      // Run server-side Smart Duplicate Check & preload chapters for mapping/approval
      setCheckingDupes(true);
      try {
        const uniqueSubIds = Array.from(
          new Set(
            [...parsed.items, ...(parsed.passages || [])]
              .map((x) => x.matchedSubjectId)
              .filter(Boolean)
          )
        );
        const chaptersBySub = {};
        await Promise.all(
          uniqueSubIds.map(async (sid) => {
            try {
              const chRes = await catalogueApi.listChapters({ subjectId: sid, limit: 500 });
              chaptersBySub[sid] = chRes?.data?.chapters || [];
            } catch {
              chaptersBySub[sid] = [];
            }
          })
        );
        setSubjectChapters(chaptersBySub);

        const nextMappings = {};
        const seedEntry = (sid, title) => {
          if (!sid || !title) return;
          const key = `${sid}|${norm(title)}`;
          if (nextMappings[key]) return;
          const list = chaptersBySub[sid] || [];
          const targetNorm = norm(title);
          const matched = list.find(
            (ch) =>
              norm(ch.title) === targetNorm ||
              (Array.isArray(ch.aliases) && ch.aliases.some((al) => norm(al) === targetNorm))
          );
          nextMappings[key] = matched
            ? { chapterId: matched._id, matchedTitle: matched.title, approved: true, autoMatched: true, linkToBlueprints: true }
            : { chapterId: "", matchedTitle: "", approved: false, autoMatched: false, linkToBlueprints: true };
        };
        parsed.items.forEach((it) => {
          if (it.domain === "ACADEMIC") seedEntry(it.matchedSubjectId, it.chapterTitle);
        });
        (parsed.passages || []).forEach((ps) => seedEntry(ps.matchedSubjectId, ps.chapterTitle));
        setChapterMappings(nextMappings);
      } catch {
        // non-blocking
      }
      try {
        const firstMatchedSub = parsed.items.find((i) => i.matchedSubjectId)?.matchedSubjectId || "";
        const res = await questionApi.bulkCheckDuplicates({
          subjectId: firstMatchedSub || undefined,
          items: parsed.items.map((it) => ({
            index: it.index,
            domain: it.domain,
            type: it.type,
            language: it.language,
            content: { text: it.text, assets: it.uploadedQuestionAsset ? [it.uploadedQuestionAsset] : [] },
            options: it.options.map((o) => ({ key: o.key, content: { text: o.text } })),
            source: it.pyq,
            hasDiagram: Boolean(it.questionMedia?.svg || it.questionMedia?.base64 || it.questionMedia?.url),
          })),
        });
        const dupMap = new Map((res?.data?.results || []).map((r) => [r.index, r]));
        setItems((prev) =>
          prev.map((it) => {
            const dup = dupMap.get(it.index) || null;
            const autoSkip =
              dup &&
              (dup.status === "EXACT_DB" || dup.status === "EXACT_BATCH" || dup.status === "PYQ_MATCH");
            return {
              ...it,
              duplicate: dup,
              selected: autoSkip ? false : it.selected,
            };
          })
        );
      } catch (err) {
        onNotice?.("error", getErrorMessage(err, "Parsed OK, but duplicate check failed"));
      } finally {
        setCheckingDupes(false);
      }
    } catch (err) {
      setParseError(err.message || "Could not parse JSON code");
      setPassages([]);
      setItems([]);
      setPackMeta(null);
      setChapterMappings({});
      setSubjectChapters({});
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      updateRawCode(text);
      await runParseAndCheck(text);
    } catch {
      setParseError("Could not read the selected file.");
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_QURIX_PACK, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample-pack.qurix.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateRawCode = (val) => {
    setRawCode(val);
    try {
      if (val) sessionStorage.setItem("qurix_code_pack_draft", val);
      else sessionStorage.removeItem("qurix_code_pack_draft");
    } catch {
      // ignore storage quota errors
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text?.trim()) {
        onNotice?.("error", "Clipboard is empty. Copy your JSON first.");
        return;
      }
      updateRawCode(text);
      await runParseAndCheck(text);
    } catch {
      onNotice?.("error", "Clipboard permission blocked — long-press and paste into the box below.");
    }
  };

  const handleLoadSample = () => {
    const str = JSON.stringify(SAMPLE_QURIX_PACK, null, 2);
    updateRawCode(str);
    runParseAndCheck(str);
  };

  const handleAttachGraphFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCropFile(file);
  };

  const handleCropConfirm = async (croppedFile) => {
    if (attachTargetIdx === null) return;
    try {
      const res = await uploadApi.uploadQuestionAsset(croppedFile);
      const asset = res?.data?.asset;
      if (!asset) throw new Error("Upload did not return image asset");
      setItems((prev) =>
        prev.map((it) => {
          if (it.index !== attachTargetIdx) return it;
          const nextErrors = it.errors.filter((er) => !er.toLowerCase().includes("diagram"));
          return {
            ...it,
            uploadedQuestionAsset: asset,
            needsDiagram: false,
            errors: nextErrors,
            selected: nextErrors.length === 0 && !it.duplicate?.isDuplicate ? true : it.selected,
          };
        })
      );
      onNotice?.("success", "Graph cropped & attached to preview card.");
    } catch (err) {
      onNotice?.("error", getErrorMessage(err, "Failed to upload graph"));
    } finally {
      setCropFile(null);
      setAttachTargetIdx(null);
    }
  };

  const uploadMediaIfNeeded = async (media, label) => {
    if (!media) return null;
    if (media.svg) {
      const file = await svgStringToPngFile(media.svg, `${label}.png`);
      const res = await uploadApi.uploadQuestionAsset(file);
      return res?.data?.asset || null;
    }
    if (media.base64) {
      const file = dataUrlToFile(media.base64, `${label}.png`);
      const res = await uploadApi.uploadQuestionAsset(file);
      return res?.data?.asset || null;
    }
    return null;
  };

  const handleApproveCreateChapter = async (entry) => {
    const current = chapterMappings[entry.key] || { linkToBlueprints: true };
    setChapterMappings((prev) => ({
      ...prev,
      [entry.key]: { ...current, creating: true, error: "" },
    }));
    try {
      const payload = {
        ...makeAutoChapterPayload(entry.chapterTitle, entry.subjectId, entry.classLevel),
        linkToSubjectBlueprints: current.linkToBlueprints !== false,
      };
      const res = await catalogueApi.createChapter(payload);
      const created = res?.data?.chapter;
      if (!created?._id) throw new Error(`Could not create chapter "${entry.chapterTitle}"`);

      setSubjectChapters((prev) => ({
        ...prev,
        [entry.subjectId]: [...(prev[entry.subjectId] || []), created],
      }));
      setChapterMappings((prev) => ({
        ...prev,
        [entry.key]: {
          chapterId: created._id,
          matchedTitle: created.title || entry.chapterTitle,
          approved: true,
          autoMatched: false,
          linkToBlueprints: current.linkToBlueprints !== false,
          creating: false,
          error: "",
        },
      }));
      onCatalogueChanged?.();
      onNotice?.(
        "success",
        `Chapter "${created.title || entry.chapterTitle}" approved & created${
          current.linkToBlueprints !== false ? " (linked to exam blueprints)" : ""
        }.`
      );
    } catch (err) {
      const msg = getErrorMessage(err, "Failed to create chapter");
      setChapterMappings((prev) => ({
        ...prev,
        [entry.key]: { ...current, creating: false, error: msg },
      }));
      onNotice?.("error", msg);
    }
  };

  const handleBatchUpload = async () => {
    const queue = items.filter((it) => it.selected && it.errors.length === 0 && it.uploadState !== "saved");
    if (queue.length === 0) {
      onNotice?.("error", "No valid selected questions to upload.");
      return;
    }

    setUploading(true);
    setProgress({ done: 0, total: queue.length, saved: 0, failed: 0 });
    setUploadActivity({ stepIndex: 0, subtitle: "Preparing batch upload...", logs: [] });

    // Local caches so we don't re-create the same subject/chapter/topic multiple times
    const subjectCache = new Map(subjects.map((s) => [norm(s.name), s._id]));
    subjects.forEach((s) => {
      if (s.code) subjectCache.set(norm(s.code), s._id);
    });
    const chapterCache = new Map(); // `${subjectId}|${norm(title)}` -> chapterId
    const topicCache = new Map(); // `${chapterId}|${norm(title)}` -> topicId
    const passageIdCache = new Map(); // passageRef -> created passageId
    let createdPassagesCount = 0;
    let syllabusModified = false;

    const resolveSubjectId = async (subjectName) => {
      const key = norm(subjectName);
      if (subjectCache.has(key)) return subjectCache.get(key);
      if (!autoCreateSyllabus) throw new Error(`Subject "${subjectName}" not found`);
      const res = await catalogueApi.createSubject(makeAutoSubjectPayload(subjectName));
      const created = res?.data?.subject;
      if (!created?._id) throw new Error(`Could not create subject "${subjectName}"`);
      subjectCache.set(key, created._id);
      syllabusModified = true;
      return created._id;
    };

    const resolveChapterId = async (subjectId, chapterTitle) => {
      const cacheKey = `${subjectId}|${norm(chapterTitle)}`;
      const mapped = chapterMappings[cacheKey]?.chapterId;
      if (mapped) return mapped;
      if (chapterCache.has(cacheKey)) return chapterCache.get(cacheKey);
      // Fetch existing chapters for this subject once (matching title + aliases)
      const listKey = `__loaded_${subjectId}`;
      if (!chapterCache.has(listKey)) {
        const res = await catalogueApi.listChapters({ subjectId, limit: 500 });
        (res?.data?.chapters || []).forEach((ch) => {
          chapterCache.set(`${subjectId}|${norm(ch.title)}`, ch._id);
          if (Array.isArray(ch.aliases)) {
            ch.aliases.forEach((al) => chapterCache.set(`${subjectId}|${norm(al)}`, ch._id));
          }
        });
        chapterCache.set(listKey, true);
      }
      if (chapterCache.has(cacheKey)) return chapterCache.get(cacheKey);
      throw new Error(`Chapter "${chapterTitle}" requires Admin approval or mapping before upload.`);
    };

    const resolveTopicSlug = async (chapterId, topicTitle) => {
      if (!topicTitle) return "";
      const slug = String(topicTitle)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 120);
      if (!slug) return "";
      const cacheKey = `${chapterId}|${slug}`;
      if (topicCache.has(cacheKey)) return topicCache.get(cacheKey);
      if (autoCreateSyllabus) {
        try {
          await catalogueApi.addChapterTopic(chapterId, { title: topicTitle.trim(), slug });
          syllabusModified = true;
        } catch {
          // Topic may already exist on chapter — non-blocking
        }
      }
      topicCache.set(cacheKey, slug);
      return slug;
    };

    const passageByRef = new Map(passages.map((p) => [p.ref, p]));
    const resolvePassageId = async (passageRef) => {
      if (!passageRef) return null;
      if (passageIdCache.has(passageRef)) return passageIdCache.get(passageRef);
      const pSpec = passageByRef.get(passageRef);
      if (!pSpec) throw new Error(`Passage "${passageRef}" not found in JSON`);

      let pSubjectId = null;
      let pChapterId = null;
      if (pSpec.subjectName) {
        pSubjectId = pSpec.matchedSubjectId || (await resolveSubjectId(pSpec.subjectName));
        if (pSpec.chapterTitle) {
          pChapterId = await resolveChapterId(pSubjectId, pSpec.chapterTitle, pSpec.classLevel);
        }
      }

      const uploadedAsset =
        pSpec.uploadedAsset || (await uploadMediaIfNeeded(pSpec.media, `passage-${pSpec.index}-diagram`));
      const pPayload = buildPassagePayload(
        { ...pSpec, uploadedAsset },
        { subjectId: pSubjectId, chapterId: pChapterId }
      );
      const res = await passageApi.create(pPayload);
      const createdPassage = res?.data?.passage;
      if (!createdPassage?._id) throw new Error(`Could not create passage "${pSpec.title}"`);
      passageIdCache.set(passageRef, createdPassage._id);
      createdPassagesCount += 1;
      return createdPassage._id;
    };

    let savedCount = 0;
    let failedCount = 0;

    for (let qIdx = 0; qIdx < queue.length; qIdx += 1) {
      const item = queue[qIdx];
      const itemLabel = `Saving question ${qIdx + 1}/${queue.length}${item.ref ? ` (${item.ref})` : ""}`;
      setUploadActivity((prev) => ({
        stepIndex: 0,
        subtitle: itemLabel,
        logs: [...prev.logs.slice(-4), { status: "active", text: itemLabel }],
      }));
      setItems((prev) =>
        prev.map((it) => (it.index === item.index ? { ...it, uploadState: "uploading", uploadError: "" } : it))
      );

      try {
        let subjectId = "";
        let chapterId = "";
        let topicSlug = "";

        if (item.domain === "ACADEMIC") {
          setUploadActivity((prev) => ({ ...prev, stepIndex: 0 }));
          subjectId = item.matchedSubjectId || (await resolveSubjectId(item.subjectName));
          chapterId = await resolveChapterId(subjectId, item.chapterTitle, item.classLevel);
          topicSlug = await resolveTopicSlug(chapterId, item.topicTitle);
        }

        // Auto-upload any inline SVG or Base64 diagrams to Cloudinary
        setUploadActivity((prev) => ({ ...prev, stepIndex: 1 }));
        const uploadedQuestionAsset =
          item.uploadedQuestionAsset ||
          (await uploadMediaIfNeeded(item.questionMedia, `q-${item.index}-diagram`));
        const uploadedSolutionAsset =
          item.uploadedSolutionAsset ||
          (await uploadMediaIfNeeded(item.solutionMedia, `q-${item.index}-solution`));

        const updatedOptions = [];
        for (const opt of item.options) {
          const uploadedAsset =
            opt.uploadedAsset ||
            (await uploadMediaIfNeeded(opt.media, `q-${item.index}-opt-${opt.key}`));
          updatedOptions.push({ ...opt, uploadedAsset });
        }

        const matchedId = item.duplicate?.matchedQuestionId;
        const isExactDbMatch = item.duplicate?.status === "EXACT_DB";
        const shouldUpdateExisting = Boolean(
          matchedId && ((updateDuplicates && isExactDbMatch) || item.confirmOverwrite)
        );

        const resolvedPassageId = item.passageRef
          ? await resolvePassageId(item.passageRef)
          : item.passageId || null;

        const payload = buildCodeItemPayload(
          {
            ...item,
            uploadedQuestionAsset,
            uploadedSolutionAsset,
            options: updatedOptions,
          },
          { subjectId, chapterId, topicSlug, passageId: resolvedPassageId, statusOverride }
        );

        setUploadActivity((prev) => ({ ...prev, stepIndex: 2 }));
        if (shouldUpdateExisting) {
          await questionApi.update(matchedId, payload);
        } else {
          await questionApi.create(payload);
        }
        savedCount += 1;
        setUploadActivity((prev) => ({
          ...prev,
          logs: [...prev.logs.slice(0, -1), { status: "done", text: `Saved question ${qIdx + 1}/${queue.length}${item.ref ? ` (${item.ref})` : ""}` }],
        }));
        setItems((prev) =>
          prev.map((it) =>
            it.index === item.index ? { ...it, uploadState: "saved", selected: false } : it
          )
        );
      } catch (err) {
        failedCount += 1;
        setUploadActivity((prev) => ({
          ...prev,
          logs: [...prev.logs.slice(0, -1), { status: "error", text: `Failed question ${qIdx + 1}/${queue.length}: ${err?.response?.data?.message || err?.message || "Error"}` }],
        }));
        const msg = getErrorMessage(err, "Upload failed");
        setItems((prev) =>
          prev.map((it) =>
            it.index === item.index ? { ...it, uploadState: "error", uploadError: msg } : it
          )
        );
      }

      setProgress({ done: qIdx + 1, total: queue.length, saved: savedCount, failed: failedCount });
    }

    setUploading(false);
    if (syllabusModified) onCatalogueChanged?.();
    if (savedCount > 0) {
      const passageNote = createdPassagesCount
        ? `${createdPassagesCount} passage${createdPassagesCount > 1 ? "s" : ""} & `
        : "";
      onNotice?.(
        "success",
        `Uploaded ${passageNote}${savedCount} question${savedCount > 1 ? "s" : ""}${
          failedCount ? ` (${failedCount} failed)` : " successfully!"
        }`
      );
      onImported?.(savedCount);
    } else {
      onNotice?.("error", `All ${failedCount} questions failed to upload. Check errors on cards.`);
    }
  };

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.qurix.json,application/json,text/plain"
        onChange={handleFileUpload}
        className="hidden"
      />
      <input
        ref={attachInputRef}
        type="file"
        accept="image/*"
        onChange={handleAttachGraphFile}
        className="hidden"
      />

      {/* Step 1: Code Pack Input Card */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <SparklesIcon className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-[#0B1A4A] sm:text-lg">
                Smart Code Pack Upload (.qurix.json)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Upload or paste AI-extracted JSON code — auto-fills metadata, renders graphs (SVG / Base64 / URL), detects duplicates, and strips preview numbering automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="xs" variant="soft" icon={SparklesIcon} onClick={handlePasteClipboard}>
              Paste JSON
            </Button>
            <Button size="xs" variant="outline" onClick={handleLoadSample}>
              Sample
            </Button>
            <Button size="xs" variant="outline" icon={DownloadIcon} onClick={handleDownloadSample}>
              Download Template
            </Button>
            <Link
              to="/admin/code-upload-docs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition-colors active:scale-95"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>Docs &amp; PDF</span>
            </Link>
            <Button
              size="xs"
              variant="primary"
              icon={LayersIcon}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload .json File
            </Button>
          </div>
        </div>

        <textarea
          rows={7}
          value={rawCode}
          onChange={(e) => updateRawCode(e.target.value)}
          placeholder='Paste your qurix.pack.v1 JSON here (or click "Upload .json File" / "Load Sample")...'
          className="w-full rounded-2xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-300 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/20"
        />

        {parseError && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={autoCreateSyllabus}
                onChange={(e) => setAutoCreateSyllabus(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Auto-add new topics to matched chapters</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-indigo-800">
              <input
                type="checkbox"
                checked={updateDuplicates}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUpdateDuplicates(checked);
                  setItems((prev) =>
                    prev.map((it) => {
                      if (
                        !it.duplicate?.matchedQuestionId ||
                        it.duplicate?.status !== "EXACT_DB" ||
                        it.errors.length > 0 ||
                        it.uploadState === "saved"
                      ) {
                        return it;
                      }
                      return { ...it, selected: checked };
                    })
                  );
                }}
                className="h-4 w-4 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Update existing duplicates</span>
            </label>

            <div className="w-48">
              <PopupSelect
                value={statusOverride}
                onChange={setStatusOverride}
                options={STATUS_OPTIONS}
                placeholder="Publish status"
              />
            </div>
          </div>

          <Button
            variant="primary"
            size="md"
            loading={checkingDupes}
            loadingText="Checking Duplicates..."
            onClick={() => runParseAndCheck(rawCode)}
            disabled={!rawCode.trim()}
          >
            Parse &amp; Preview Pack
          </Button>
        </div>
      </div>

      {/* Step 2: Intelligent Live Preview */}
      {items.length > 0 && (
        <div className="space-y-4">
          {/* Summary & Action Strip */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#0B1A4A] sm:text-base">
                  {packMeta?.title || "Code Pack Preview"}
                </h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    {stats.total} Total
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                    {stats.selected} Selected
                  </span>
                  {stats.dupes > 0 && (
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700">
                      {stats.dupes} Duplicates Found
                    </span>
                  )}
                  {stats.graphsReady > 0 && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                      {stats.graphsReady} Graphs Ready
                    </span>
                  )}
                  {stats.needsGraph > 0 && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">
                      {stats.needsGraph} Need Graph
                    </span>
                  )}
                  {stats.invalid > 0 && (
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-800">
                      {stats.invalid} Invalid
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setItems((prev) =>
                      prev.map((it) => ({
                        ...it,
                        selected: it.errors.length === 0 && !it.duplicate?.isDuplicate && it.uploadState !== "saved",
                      }))
                    )
                  }
                >
                  Select Clean Only
                </Button>
                <Button
                  size="sm"
                  variant="success"
                  icon={CheckCircleIcon}
                  loading={uploading}
                  loadingText={`Uploading ${progress.done}/${progress.total}...`}
                  disabled={stats.selected === 0 || checkingDupes || hasPendingChapterApprovals}
                  onClick={handleBatchUpload}
                >
                  Upload {stats.selected} Questions
                </Button>
              </div>
            </div>

            {uploading && progress.total > 0 && (
              <BulkActivityPanel
                title={uploadActivity.subtitle || `Uploading ${progress.done}/${progress.total}...`}
                subtitle="Processing syllabus, media assets & question bank in background"
                steps={[
                  "Resolving subject & chapter",
                  "Uploading diagrams & OCR",
                  "Saving question to bank",
                  "Syncing syllabus & blueprints",
                ]}
                activeStepIndex={uploadActivity.stepIndex}
                percent={Math.round((progress.done / progress.total) * 100)}
                statsText={`Processed ${progress.done} of ${progress.total} • Saved: ${progress.saved} • Failed: ${progress.failed}`}
                recentLogs={uploadActivity.logs}
              />
            )}
          </div>

          {/* Chapter Mapping & Admin Approval Gate */}
          {chapterEntries.length > 0 && (
            <div
              className={`rounded-3xl border p-4 shadow-xs sm:p-5 space-y-3 ${
                hasPendingChapterApprovals
                  ? "border-amber-300 bg-amber-50/70"
                  : "border-emerald-200 bg-emerald-50/40"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1A4A]">
                    Chapter Mapping &amp; Admin Approval
                  </h4>
                  <p className="text-[11px] font-medium text-slate-600">
                    {hasPendingChapterApprovals
                      ? "Unmatched chapters will NOT be auto-created. Select an existing chapter or approve & create a new one below."
                      : "All incoming chapters are mapped to existing syllabus chapters. You can override any mapping below."}
                  </p>
                </div>
                {hasPendingChapterApprovals && (
                  <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                    {pendingChapterApprovals.length} Approval Required
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {chapterEntries.map((entry) => {
                  const mapping = chapterMappings[entry.key] || {};
                  const options = subjectChapters[entry.subjectId] || [];
                  const isMapped = Boolean(mapping.chapterId);
                  return (
                    <div
                      key={entry.key}
                      className="flex flex-col gap-2 rounded-2xl border border-slate-200/90 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-[#0B1A4A]">
                            {entry.subjectName} &rarr; &ldquo;{entry.chapterTitle}&rdquo;
                          </span>
                          {entry.count > 0 && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {entry.count} Q{entry.count === 1 ? "" : "s"}
                            </span>
                          )}
                          {isMapped ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                              {mapping.autoMatched ? "Matched" : "Approved"}
                            </span>
                          ) : (
                            <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              Approval Required
                            </span>
                          )}
                        </div>
                        {mapping.error && (
                          <p className="text-[11px] font-semibold text-red-600">{mapping.error}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Select chapter for ${entry.chapterTitle}`}
                          value={mapping.chapterId || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            const chosen = options.find((c) => c._id === val);
                            setChapterMappings((prev) => ({
                              ...prev,
                              [entry.key]: {
                                ...(prev[entry.key] || { linkToBlueprints: true }),
                                chapterId: val,
                                matchedTitle: chosen?.title || "",
                                approved: Boolean(val),
                                autoMatched: false,
                                error: "",
                              },
                            }));
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                        >
                          <option value="">-- Select existing chapter --</option>
                          {options.map((ch) => (
                            <option key={ch._id} value={ch._id}>
                              {ch.title}
                            </option>
                          ))}
                        </select>

                        {!isMapped && (
                          <>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                              <input
                                type="checkbox"
                                checked={mapping.linkToBlueprints !== false}
                                onChange={(e) =>
                                  setChapterMappings((prev) => ({
                                    ...prev,
                                    [entry.key]: {
                                      ...(prev[entry.key] || {}),
                                      linkToBlueprints: e.target.checked,
                                    },
                                  }))
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                              />
                              <span>Add to Blueprints</span>
                            </label>
                            <Button
                              size="xs"
                              variant="primary"
                              loading={Boolean(mapping.creating)}
                              loadingText="Creating..."
                              onClick={() => handleApproveCreateChapter(entry)}
                            >
                              Approve &amp; Create Chapter
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Passages Preview */}
          {passages.length > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-teal-800">
                Passages in Pack ({passages.length}) — auto-created &amp; linked on upload
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {passages.map((p) => {
                  const linkedCount = items.filter((it) => it.passageRef === p.ref).length;
                  return (
                    <div
                      key={p.ref}
                      className="rounded-xl border border-teal-200/80 bg-white px-3 py-2 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-teal-900">
                          [{p.ref}] {p.title}
                        </span>
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          {linkedCount} Q{linkedCount === 1 ? "" : "s"}
                        </span>
                      </div>
                      {p.text && (
                        <p className="line-clamp-2 text-[11px] text-slate-600">{p.text}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Question Cards */}
          <div className="space-y-3.5">
            {items.map((it) => {
              const dupBadge = it.duplicate?.isDuplicate ? DUPLICATE_BADGE[it.duplicate.status] : null;
              const isSaved = it.uploadState === "saved";

              return (
                <div
                  key={it.index}
                  className={`rounded-3xl border bg-white p-4 shadow-xs transition-all sm:p-5 space-y-3 ${
                    isSaved
                      ? "border-emerald-300 bg-emerald-50/30"
                      : dupBadge
                        ? "border-red-200/90"
                        : it.errors.length > 0
                          ? "border-amber-300"
                          : "border-slate-200/90"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={it.selected}
                          disabled={isSaved || uploading}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.index === it.index ? { ...x, selected: e.target.checked } : x
                              )
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <span
                          title="Preview reference only — stripped before saving to DB"
                          className="rounded-lg bg-[#0B1A4A] px-2 py-0.5 text-white"
                        >
                          {it.ref}
                        </span>
                      </label>

                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
                        {it.profileId}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                        {it.type}
                      </span>
                      {it.subjectName && (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                          {it.subjectName}
                        </span>
                      )}
                      {it.chapterTitle && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                          {it.chapterTitle}
                        </span>
                      )}
                      {it.passageRef && (
                        <span
                          title={it.passageTitle || `Passage ${it.passageRef}`}
                          className="rounded-full bg-teal-50 px-2.5 py-0.5 text-teal-700"
                        >
                          Passage {it.passageRef}{it.passageOrder ? ` #${it.passageOrder}` : ""}
                        </span>
                      )}
                      {it.pyq?.isPyq && (
                        <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700">
                          PYQ {it.pyq.examCode} {it.pyq.year || ""}
                        </span>
                      )}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                        +{it.marks.positive}/-{it.marks.negative}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isSaved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      )}
                      {it.uploadState === "uploading" && <Spinner className="h-4 w-4 text-blue-600" />}
                      <Button
                        size="xs"
                        variant={it.needsDiagram && !it.uploadedQuestionAsset ? "primary" : "outline"}
                        icon={ImageIcon}
                        disabled={isSaved || uploading}
                        onClick={() => {
                          setAttachTargetIdx(it.index);
                          attachInputRef.current?.click();
                        }}
                      >
                        {it.uploadedQuestionAsset ? "Replace Graph" : "Attach Graph"}
                      </Button>
                    </div>
                  </div>

                  {/* Duplicate or Validation Banners */}
                  {dupBadge && (
                    <div className={`rounded-xl border px-3 py-2.5 text-xs space-y-2 ${dupBadge.cls}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                        <span>
                          {dupBadge.label} ({it.duplicate.similarity}%) — {it.duplicate.reason}
                        </span>
                      </div>
                      {it.duplicate.matchedQuestionId && it.duplicate.status !== "EXACT_DB" ? (
                        <div className="space-y-2">
                          <div className="grid gap-2 sm:grid-cols-2 text-[11px]">
                            <div className="rounded-lg border border-current/15 bg-white/80 p-2 text-slate-800">
                              <p className="font-extrabold uppercase tracking-wider text-[10px] text-slate-500">
                                Incoming ({it.ref})
                              </p>
                              <p className="mt-0.5 line-clamp-3">{it.text || "—"}</p>
                            </div>
                            <div className="rounded-lg border border-current/15 bg-white/80 p-2 text-slate-800">
                              <p className="font-extrabold uppercase tracking-wider text-[10px] text-slate-500">
                                Existing in DB
                              </p>
                              <p className="mt-0.5 line-clamp-3">
                                {it.duplicate.matchedPreview || "Matched question preview unavailable"}
                              </p>
                            </div>
                          </div>
                          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold">
                            <input
                              type="checkbox"
                              checked={Boolean(it.confirmOverwrite)}
                              disabled={isSaved || uploading}
                              onChange={(e) => {
                                const confirmed = e.target.checked;
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.index === it.index
                                      ? {
                                          ...x,
                                          confirmOverwrite: confirmed,
                                          selected: confirmed ? true : x.selected,
                                        }
                                      : x
                                  )
                                );
                              }}
                              className="h-3.5 w-3.5 rounded border-current text-indigo-600"
                            />
                            <span>Confirm overwrite of existing question ({it.ref})</span>
                          </label>
                        </div>
                      ) : (
                        it.duplicate.matchedPreview && (
                          <p className="mt-0.5 text-[11px] opacity-85">
                            Existing: “{it.duplicate.matchedPreview}”
                          </p>
                        )
                      )}
                    </div>
                  )}

                  {it.errors.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                      {it.errors.join(" • ")}
                    </div>
                  )}

                  {it.uploadError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                      Upload error: {it.uploadError}
                    </div>
                  )}

                  {/* Question Stem */}
                  {it.text && (
                    <div className="text-sm leading-relaxed text-slate-900 sm:text-[15px]">
                      <MathText text={it.text} />
                    </div>
                  )}

                  {/* Live Graph / Diagram Preview */}
                  {it.uploadedQuestionAsset ? (
                    <DiagramImage
                      src={it.uploadedQuestionAsset.secureUrl || it.uploadedQuestionAsset.url}
                      alt="Attached question diagram"
                      variant="full"
                    />
                  ) : it.questionMedia?.svg ? (
                    <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white p-3">
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                        Inline SVG Graph (auto-uploads as crisp PNG)
                      </p>
                      <img
                        src={svgToSafeDataUrl(it.questionMedia.svg)}
                        alt={it.questionMedia.alt || "Inline SVG diagram preview"}
                        className="h-auto w-full max-w-md"
                      />
                    </div>
                  ) : it.questionMedia?.base64 || it.questionMedia?.url ? (
                    <DiagramImage
                      src={it.questionMedia.base64 || it.questionMedia.url}
                      alt={it.questionMedia.alt}
                      variant="full"
                    />
                  ) : it.needsDiagram ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                      <span>
                        <strong>Graph needed:</strong> {it.diagramHint || "Tap Attach Graph to crop & add diagram"}
                      </span>
                    </div>
                  ) : null}

                  {/* Options Preview (Exact A/B/C/D order — never shuffled) */}
                  {it.options.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {it.options.map((opt) => {
                        const isCorrect = it.correctOptions.includes(opt.key);
                        return (
                          <div
                            key={opt.key}
                            className={`rounded-xl border px-3 py-2 text-xs sm:text-sm ${
                              isCorrect
                                ? "border-emerald-300 bg-emerald-50/70 font-semibold text-emerald-950"
                                : "border-slate-200 bg-slate-50/60 text-slate-800"
                            }`}
                          >
                            <span className="mr-1.5 font-extrabold text-[#0B1A4A]">{opt.key}.</span>
                            <MathText text={opt.text} />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Numerical Answer Preview */}
                  {(it.type === "NUMERICAL" || it.type === "INTEGER") && (
                    <div className="inline-flex rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                      Answer: {it.numericValue ?? `${it.numericRange?.min} – ${it.numericRange?.max}`}
                    </div>
                  )}

                  {/* Collapsible Step-by-Step Solution */}
                  {(it.solutionText || it.solutionMedia?.svg || it.solutionMedia?.url) && (
                    <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSol((prev) => ({ ...prev, [it.index]: !prev[it.index] }))
                        }
                        className="flex w-full items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-wider text-blue-800"
                      >
                        <span>Model Solution</span>
                        <span>{expandedSol[it.index] ? "Hide" : "Preview"}</span>
                      </button>
                      {expandedSol[it.index] && (
                        <div className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                          {it.solutionText && <MathText text={it.solutionText} />}
                          {it.solutionHint && (
                            <p className="text-xs text-slate-600">
                              <strong>Hint:</strong> <MathText text={it.solutionHint} />
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Crop Modal for Attaching Graphs to Any Preview Card */}
      <ImageCropModal
        file={cropFile}
        title="Crop & Attach Graph"
        onCancel={() => {
          setCropFile(null);
          setAttachTargetIdx(null);
        }}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
}
