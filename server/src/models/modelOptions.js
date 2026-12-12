export const modelOptions = {
  timestamps: true,
  versionKey: false,
  strict: 'throw',
};

export function serializeSafeUser(_document, value) {
  delete value.passwordHash;
  delete value.tokenVersion;
  return value;
}
