-- Creates base Users and Reports tables and imports legacy users while preserving their identifiers.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @ImportLegacy BIT = 0;

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    SET @ImportLegacy = 1;
    CREATE TABLE dbo.Users (
        User_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        UserName NVARCHAR(100) NOT NULL,
        Email VARCHAR(254) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
        Password VARCHAR(255) NOT NULL,
        Profile_Image NVARCHAR(2048) NULL
    );
END;

IF OBJECT_ID(N'dbo.Reports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Reports (
        Report_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Reports PRIMARY KEY,
        User_ID INT NOT NULL,
        Latitude DECIMAL(9,6) NOT NULL,
        Longitude DECIMAL(9,6) NOT NULL,
        Description NVARCHAR(2000) NOT NULL,
        Severity NVARCHAR(20) NOT NULL,
        Condition_Type NVARCHAR(50) NOT NULL,
        Image_Link NVARCHAR(2048) NULL,
        CONSTRAINT FK_Reports_Users FOREIGN KEY (User_ID) REFERENCES dbo.Users(User_ID),
        CONSTRAINT CK_Reports_Latitude CHECK (Latitude BETWEEN -90 AND 90),
        CONSTRAINT CK_Reports_Longitude CHECK (Longitude BETWEEN -180 AND 180),
        CONSTRAINT CK_Reports_Description CHECK (LEN(LTRIM(RTRIM(Description))) > 0),
        CONSTRAINT CK_Reports_Severity CHECK (Severity IN ('Low', 'Moderate', 'High')),
        CONSTRAINT CK_Reports_Condition CHECK (Condition_Type IN ('Pothole', 'Road Block', 'Flooding', 'Land Slide', 'Construction', 'Other'))
    );
    CREATE INDEX IX_Reports_User_ID ON dbo.Reports(User_ID);
END;

-- Copy data from the old dbo.User table (left intact), keeping IDs
IF @ImportLegacy = 1 AND OBJECT_ID(N'dbo.User', N'U') IS NOT NULL
BEGIN
    EXEC sp_executesql N'
        SET IDENTITY_INSERT dbo.Users ON;
        INSERT INTO dbo.Users (User_ID, UserName, Email, Password, Profile_Image)
        SELECT old.User_ID, old.UserName, LOWER(LTRIM(RTRIM(old.Email))), old.Password, old.Profile_Image
        FROM dbo.[User] old;
        SET IDENTITY_INSERT dbo.Users OFF;
    ';
END;

-- Repoint existing Reports FK from dbo.User to dbo.Users
DECLARE @fk SYSNAME = (
    SELECT TOP 1 name FROM sys.foreign_keys
    WHERE parent_object_id = OBJECT_ID(N'dbo.Reports')
      AND referenced_object_id = OBJECT_ID(N'dbo.User')
);
IF @fk IS NOT NULL
BEGIN
    EXEC (N'ALTER TABLE dbo.Reports DROP CONSTRAINT ' + N'[' + @fk + N']; '
        + N'ALTER TABLE dbo.Reports ADD CONSTRAINT FK_Reports_Users FOREIGN KEY (User_ID) REFERENCES dbo.Users(User_ID);');
END;

COMMIT TRANSACTION;