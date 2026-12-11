export function searchableName(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
