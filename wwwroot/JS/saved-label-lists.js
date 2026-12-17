const storageKey = "fruitflystock.saved-label-lists.v1";

export function loadSavedLists() {
    return window.localStorage.getItem(storageKey) ?? "[]";
}

export function storeSavedLists(serializedLists) {
    JSON.parse(serializedLists);
    window.localStorage.setItem(storageKey, serializedLists);
}
