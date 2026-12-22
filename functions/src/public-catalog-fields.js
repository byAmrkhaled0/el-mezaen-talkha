const fields = Object.freeze({
  branches: ['nameAr','nameEn','addressAr','addressEn','active','catalogVisible','published','status','openingTime','closingTime','slotMinutes','phone','secondaryPhone','whatsapp','mapsUrl','imageUrl','facebook','instagram','tiktok','sortOrder'],
  categories: ['nameAr','nameEn','active','catalogVisible','published','sortOrder','icon'],
  faqs: ['questionAr','questionEn','answerAr','answerEn','keywords','branchIds','active','catalogVisible','published','sortOrder'],
  translations: ['key','ar','en','active','sortOrder'],
});

export function projectPublicCatalogDocument(collection, snapshot) {
  const allowed = fields[collection];
  if (!allowed) return null;
  const data = snapshot.data() || {};
  const projected = { id: snapshot.id };
  for (const key of allowed) if (Object.hasOwn(data, key)) projected[key] = data[key];
  return projected;
}
