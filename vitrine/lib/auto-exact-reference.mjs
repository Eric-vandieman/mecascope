// Evidence of a quoted OEM on the listing, not a fitment or inventory check.
const canonical = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const separator = '[ \\t\\u00a0\\u202f._/-]*';
const oemLabel = String.raw`(?:OEM|O\.E\.M\.|OE|O/E|r[eé]f(?:[eé]rence)?(?:\s+(?:constructeur|OEM|origine))?|part\s+(?:number|no\.?))`;

export function requiresExactOem(criteria) {
 return criteria?.acceptCompatible !== 'oui' && /[A-Za-z0-9]/.test(String(criteria?.ref ?? ''));
}

export function exactListedOem(criteria, offer) {
 if (!requiresExactOem(criteria)) return null;
 const ref = canonical(criteria.ref);
 if (ref.length < 5 || ref.length > 24 || !/\d/.test(ref) || offer?.composant_seul || offer?.annee_coherente === false) return null;
 const title = String(offer.titre || '').trim();
 const excerpt = String(offer.extrait || '').trim();
 const code = [...ref].join(separator);
 // Never match a prefix or the inside of a different catalogue number.
 const tail = String.raw`(?![A-Z0-9]|[._/-][A-Z0-9])`;
 const titlePattern = new RegExp(String.raw`(?:^|[^A-Z0-9._/-])` + code + tail, 'i');
 const labelPattern = new RegExp(String.raw`\b` + oemLabel + String.raw`\s*[:#°=-]?\s*(` + code + ')' + tail, 'i');
 const inTitle = title.match(titlePattern), inExcerpt = excerpt.match(labelPattern);
 if (!inTitle && !inExcerpt) return null;
 const usedText = inTitle ? title : excerpt, usedMatch = inTitle || inExcerpt;
 const after = usedText.slice(usedMatch.index + usedMatch[0].length);
 // A separated suffix can denote another version, e.g. "1P0 821 022 A B".
 if (/^\s+(?:[A-Z]|\d{1,4})(?=$|\s|[,.;)])/u.test(after)) return null;
 if (/\b(?:compatible\s+(?:avec|with)|remplace|replaces|[eé]quivalent\s+[aà]|alternative\s+to|not\s+for|sauf)\b/i.test(usedText.slice(Math.max(0, usedMatch.index - 35), usedMatch.index))) return null;
 const otherStructuredCode = (offer?.preuves?.references_oem || []).some(x => {
  const stated = String(x.reference || '').trim();
  const normalized = canonical(stated);
  return /^[A-Z0-9./_-]+$/i.test(stated) && /\d/.test(normalized) && normalized !== ref;
 });
 if (otherStructuredCode) return null;
 return { reference:ref, emplacement:inTitle ? 'titre_annonce' : 'reference_annonce' };
}
