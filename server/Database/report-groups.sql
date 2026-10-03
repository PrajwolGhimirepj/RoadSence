-- Allows multiple conditions and adds the self-referencing report link used to group nearby submissions.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF OBJECT_ID('dbo.CK_Reports_Condition', 'C') IS NOT NULL
    ALTER TABLE dbo.Reports DROP CONSTRAINT CK_Reports_Condition;
ALTER TABLE dbo.Reports ALTER COLUMN Condition_Type NVARCHAR(255) NOT NULL;
IF COL_LENGTH('dbo.Reports', 'Master_Report_ID') IS NULL
BEGIN
    ALTER TABLE dbo.Reports ADD Master_Report_ID INT NULL;
    EXEC(N'ALTER TABLE dbo.Reports ADD CONSTRAINT FK_Reports_Master
        FOREIGN KEY (Master_Report_ID) REFERENCES dbo.Reports(Report_ID);
        ALTER TABLE dbo.Reports ADD CONSTRAINT CK_Reports_Master CHECK (Master_Report_ID <> Report_ID);
        CREATE INDEX IX_Reports_Master ON dbo.Reports(Master_Report_ID);');
END;
COMMIT TRANSACTION;
