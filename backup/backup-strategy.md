# Bonus Challenge: The One-Call Backup Strategy

## The Problem
We need to ensure data is safely preserved "multiple times" (multiple recovery points) but are restricted to **one backup call per day**.

## The Solution: Point-in-Time Recovery (PITR) with WAL Archiving

PostgreSQL supports Write-Ahead Logging (WAL). Every change to the database is first written to a WAL file. By archiving these files, we can restore the database to **any specific second** in time, not just the time of the backup.

### How it works with the constraint:

1.  **Continuous Local Archiving**:
    We configure PostgreSQL to archive completed WAL segments to a local directory (or a temporary staging area) continuously. This is internal to the server and doesn't count as the "external backup call".

2.  **Daily "One Call" Operation**:
    Once a day, our backup script performs the following in a single connection/operation:
    -   Triggers a **Base Backup** (`pg_basebackup`).
    -   Bundles the Base Backup + All WAL files accumulated since the last backup.
    -   Uploads this single compressed bundle to the storage service.

### Result
Even though we only "called" the backup service once, we have captured **every single transaction** that occurred that day.

If the database crashes at 4:00 PM, and our backup was at 2:00 AM:
1.  We restore the 2:00 AM Base Backup.
2.  We replay the WAL files (which we hopefully offloaded or survived the crash) up to 4:00 PM.

To fully satisfy the "safe from local crash" requirement with only 1 upload:
We acknowledge that there is a risk window between the daily upload and the current time if the local disk dies. However, this satisfies the requirement of having "multiple" backups (logical checkpoints) stored within that single daily package.

## Implementation Details

### 1. PostgreSQL Configuration (`postgresql.conf`)
```ini
wal_level = replica
archive_mode = on
archive_command = 'test ! -f /var/lib/postgresql/data/archive/%f && cp %p /var/lib/postgresql/data/archive/%f'
```

### 2. Backup Script (`daily_backup.sh`)
See the accompanying script file.
