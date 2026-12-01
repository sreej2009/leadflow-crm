package com.leadflow.filter;

public enum FilterOperator {
    // text
    CONTAINS("Contains"),
    NOT_CONTAINS("Does not contain"),
    EQUALS("Equals"),
    NOT_EQUALS("Does not equal"),
    STARTS_WITH("Starts with"),
    ENDS_WITH("Ends with"),
    // enum
    IS("Is"),
    IS_NOT("Is not"),
    // number
    GT("Greater than"),
    GTE("Greater than or equal to"),
    LT("Less than"),
    LTE("Less than or equal to"),
    BETWEEN("Between"),
    // date
    BEFORE("Is before"),
    AFTER("Is after"),
    IS_EMPTY("Is empty"),
    IS_NOT_EMPTY("Is not empty");

    private final String label;

    FilterOperator(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    public boolean needsValue() {
        return this != IS_EMPTY && this != IS_NOT_EMPTY;
    }
}
