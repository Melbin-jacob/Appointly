// src/utils/slugify.js
const { vendorsDB } = require('../config/supabase');

function toSlug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
}

async function generateSlug(businessName) {
  const base = toSlug(businessName);
  let slug   = base;
  let suffix = 1;

  // Ensure uniqueness
  while (true) {
    const { data } = await vendorsDB()
      .from('businesses')
      .select('id')
      .eq('profile_slug', slug)
      .maybeSingle();

    if (!data) break; // slug is free
    slug = `${base}-${suffix++}`;
  }

  return slug;
}

module.exports = { generateSlug, toSlug };
