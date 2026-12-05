# Undo scripts
Database side of a rollback. Run them newest first (013, then 012, then 011), only down to the version you go back to.
010 adds columns and a function only: older code ignores them, nothing to undo.
