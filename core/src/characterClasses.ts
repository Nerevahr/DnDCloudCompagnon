// Une classe d'un personnage : elle porte son propre niveau et sa sous-classe.
// Un personnage peut en avoir plusieurs (multiclassage).
export interface CharacterClass {
    Name: string;
    Subclass: string;
    Level: number;
}

// Niveau d'aventurier : somme des niveaux de toutes les classes du personnage
export const adventurerLevel = (classes: readonly { Level: number }[]): number =>
    classes.reduce((total, { Level }) => total + Level, 0);

// Classes d'un personnage stocké. Les personnages créés avant le multiclassage n'ont pas de liste
// `Classes` mais les champs `Class`, `Subclass` et `Level` : ils sont lus comme une classe unique.
export const classesOf = (item: Record<string, unknown>): CharacterClass[] | undefined => {
    if (Array.isArray(item.Classes)) {
        return item.Classes as CharacterClass[];
    }
    if (typeof item.Class === "string") {
        return [{
            Name: item.Class,
            Subclass: typeof item.Subclass === "string" ? item.Subclass : "",
            Level: typeof item.Level === "number" ? item.Level : 1
        }];
    }
    return undefined;
};

// Représentation d'un personnage stocké : `Classes` (y compris pour un ancien enregistrement) et le niveau
// d'aventurier `Level`, qui est toujours calculé et jamais stocké (il ne peut donc pas être périmé).
export const withClasses = <T extends Record<string, unknown>>(item: T) => {
    const { Class, Subclass, Level, Classes, ...rest } = item;
    const classes = classesOf(item);
    return classes ? { ...rest, Classes: classes, Level: adventurerLevel(classes) } : rest;
};
