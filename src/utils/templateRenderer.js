export const renderTemplate = (body, variables = {}) => {
  if (!body) return '';

  return body.replace(/\{(\w+)\}/g, (_match, key) => {
    const value = variables[key];
    return value === null || value === undefined ? '' : String(value);
  });
};
