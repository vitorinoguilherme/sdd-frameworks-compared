function sanitizeText(input) {
  return String(input).replace(/<[^>]*>/g, '');
}

module.exports = { sanitizeText };
