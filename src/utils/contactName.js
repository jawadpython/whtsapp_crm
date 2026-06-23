const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');

let businessNameChecker = () => false;

export const setBusinessNameChecker = (checker) => {
  businessNameChecker = typeof checker === 'function' ? checker : () => false;
};

export const isBusinessOwnedName = (name) => businessNameChecker(name);

export const isPhoneLikeName = (name, phone = null) => {
  if (!name || typeof name !== 'string') {
    return true;
  }

  const trimmed = name.trim();

  if (!trimmed) {
    return true;
  }

  if (trimmed.includes('@')) {
    return true;
  }

  if (/^\+?\d[\d\s().-]{7,}$/.test(trimmed)) {
    return true;
  }

  const nameDigits = digitsOnly(trimmed);

  if (nameDigits.length >= 8 && nameDigits.length <= 15 && /^[\d\s+\-().]+$/.test(trimmed)) {
    return true;
  }

  if (phone) {
    const phoneDigits = digitsOnly(phone);

    if (phoneDigits && nameDigits === phoneDigits) {
      return true;
    }

    if (phoneDigits.length >= 8 && nameDigits.length >= 8) {
      if (phoneDigits.endsWith(nameDigits) || nameDigits.endsWith(phoneDigits)) {
        return true;
      }
    }
  }

  return false;
};

export const sanitizeContactName = (name, phone = null) => {
  if (!name || typeof name !== 'string') {
    return null;
  }

  const trimmed = name.replace(/\s+/g, ' ').trim();

  if (!trimmed || trimmed.length < 2) {
    return null;
  }

  if (isPhoneLikeName(trimmed, phone)) {
    return null;
  }

  if (isBusinessOwnedName(trimmed)) {
    return null;
  }

  return trimmed;
};

export const pickContactName = (candidates, phone = null) => {
  for (const candidate of candidates) {
    const sanitized = sanitizeContactName(candidate, phone);

    if (sanitized) {
      return sanitized;
    }
  }

  return null;
};

export const shouldReplaceLeadName = (currentName, nextName, phone = null) => {
  const next = sanitizeContactName(nextName, phone);

  if (!next) {
    return { replace: false, name: null };
  }

  if (!currentName || !String(currentName).trim()) {
    return { replace: true, name: next };
  }

  if (isPhoneLikeName(currentName, phone)) {
    return { replace: true, name: next };
  }

  if (isBusinessOwnedName(currentName)) {
    return { replace: true, name: next };
  }

  if (!sanitizeContactName(currentName, phone)) {
    return { replace: true, name: next };
  }

  return { replace: false, name: null };
};

export const displayLeadName = (lead) => {
  const phone = lead?.phone ?? null;
  const name = lead?.name?.trim();

  if (name && !isPhoneLikeName(name, phone) && !isBusinessOwnedName(name)) {
    return name;
  }

  return phone ?? name ?? 'Unknown';
};
