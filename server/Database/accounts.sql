-- Adds permission levels and staff membership tables, synchronizing membership with account roles.
-- Staff records share the existing identity so profile/report foreign keys stay valid.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF COL_LENGTH('dbo.Users', 'Permission_Level') IS NULL
    ALTER TABLE dbo.Users ADD Permission_Level AS
        (CASE Role WHEN 'admin' THEN 2 WHEN 'personnel' THEN 1 ELSE 0 END) PERSISTED;

IF OBJECT_ID(N'dbo.Admin', N'U') IS NULL
    CREATE TABLE dbo.Admin (
        User_ID INT NOT NULL CONSTRAINT PK_Admin PRIMARY KEY,
        Permission_Level TINYINT NOT NULL CONSTRAINT DF_Admin_Permission DEFAULT 2,
        CONSTRAINT CK_Admin_Permission CHECK (Permission_Level = 2),
        CONSTRAINT FK_Admin_Users FOREIGN KEY (User_ID) REFERENCES dbo.Users(User_ID) ON DELETE CASCADE
    );
IF OBJECT_ID(N'dbo.Personnel', N'U') IS NULL
    CREATE TABLE dbo.Personnel (
        User_ID INT NOT NULL CONSTRAINT PK_Personnel PRIMARY KEY,
        Permission_Level TINYINT NOT NULL CONSTRAINT DF_Personnel_Permission DEFAULT 1,
        CONSTRAINT CK_Personnel_Permission CHECK (Permission_Level = 1),
        CONSTRAINT FK_Personnel_Users FOREIGN KEY (User_ID) REFERENCES dbo.Users(User_ID) ON DELETE CASCADE
    );

DELETE a FROM dbo.Admin a JOIN dbo.Users u ON u.User_ID = a.User_ID WHERE u.Role <> 'admin';
DELETE p FROM dbo.Personnel p JOIN dbo.Users u ON u.User_ID = p.User_ID WHERE u.Role <> 'personnel';
INSERT INTO dbo.Admin (User_ID)
    SELECT User_ID FROM dbo.Users u WHERE Role = 'admin'
    AND NOT EXISTS (SELECT 1 FROM dbo.Admin a WHERE a.User_ID = u.User_ID);
INSERT INTO dbo.Personnel (User_ID)
    SELECT User_ID FROM dbo.Users u WHERE Role = 'personnel'
    AND NOT EXISTS (SELECT 1 FROM dbo.Personnel p WHERE p.User_ID = u.User_ID);
COMMIT TRANSACTION;
