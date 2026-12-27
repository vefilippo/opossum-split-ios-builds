type Person = { friend: { name: string | null; email: string | null } };

/** The people whose name or email contains the search text; everyone when it's empty. */
export const filterPeople = <P extends Person>(people: readonly P[], search: string): P[] => {
  const query = search.trim().toLocaleLowerCase();
  return people.filter(({ friend }) =>
    `${friend.name ?? ''} ${friend.email ?? ''}`.toLocaleLowerCase().includes(query),
  );
};
