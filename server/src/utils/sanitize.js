import crypto from "node:crypto";

/**
 * রেজেক্স সার্চে ReDoS বা স্পেশাল ক্যারেক্টার এরর এড়াতে স্ট্রিং এস্কেপ করে।
 */
export const escapeRegex = (value = "") =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * টাইটেল বা নাম থেকে ক্লিন URL-friendly slug তৈরি করে।
 */
export const slugify = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * বাংলা বা অন্য নন-ASCII টাইটেলের ক্ষেত্রেও যাতে সবসময় ভ্যালিড ASCII স্লাগ তৈরি হয়।
 */
export const safeSlugify = (value = "", prefix = "item") => {
  const direct = slugify(value);
  if (direct.length >= 2) return direct;
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  const hash = crypto
    .createHash("sha1")
    .update(trimmed.toLowerCase())
    .digest("hex")
    .slice(0, 8);
  return `${prefix}-${hash}`;
};
