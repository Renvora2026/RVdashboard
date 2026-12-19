const normalizeCodeForSort = (code) =>
  String(code || '')
    .trim()
    .toUpperCase()
    .replace(/^RVT[\s-]*0*([A-Z])/i, 'RVT00$1')
    .replace(/\s+/g, '');

export const compareEmployeeCodes = (codeA, codeB, nameA = '', nameB = '') => {
  const rawA = String(codeA || '').trim();
  const rawB = String(codeB || '').trim();

  if (!rawA && rawB) return 1;
  if (rawA && !rawB) return -1;

  if (rawA && rawB) {
    const normA = normalizeCodeForSort(rawA);
    const normB = normalizeCodeForSort(rawB);
    const codeDiff = normA.localeCompare(normB, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    if (codeDiff !== 0) return codeDiff;

    const rawDiff = rawA.localeCompare(rawB, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    if (rawDiff !== 0) return rawDiff;
  }

  return String(nameA || '').localeCompare(String(nameB || ''), undefined, {
    sensitivity: 'base',
  });
};

export const sortByEmployeeCode = (items, getCode, getName) => {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) =>
    compareEmployeeCodes(
      getCode ? getCode(a) : a?.employeeCode ?? a?.employee_code ?? '',
      getCode ? getCode(b) : b?.employeeCode ?? b?.employee_code ?? '',
      getName ? getName(a) : a?.name ?? '',
      getName ? getName(b) : b?.name ?? ''
    )
  );
};
