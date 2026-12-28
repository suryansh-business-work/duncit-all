/**
 * The generated GraphQL enum member spelled like a shared schema's plain
 * string, or `fallback` for a value this build's schema does not have.
 */
export const enumMember = <Member extends string>(
  members: Readonly<Record<string, Member>>,
  value: string,
  fallback: Member,
): Member => Object.values(members).find((member) => member === value) ?? fallback;
