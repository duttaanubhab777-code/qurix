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
