-- 1. Add roles to the existing Users table
ALTER TABLE Users
ADD role VARCHAR(20) NOT NULL
    CONSTRAINT DF_Users_role DEFAULT 'citizen'
    CONSTRAINT CK_Users_role CHECK (role IN ('citizen', 'personnel', 'admin'));
GO
ALTER TABLE Users
ADD created_at DATETIME2 NOT NULL
    CONSTRAINT DF_Users_created_at DEFAULT SYSDATETIME(),
    report_blocked_until DATETIME2 NULL;
GO
-- 2. Reports table
CREATE TABLE Reports (
    id               INT IDENTITY(1,1) PRIMARY KEY,
    reporter_id      INT NOT NULL FOREIGN KEY REFERENCES Users(id),
    latitude         DECIMAL(9,6) NOT NULL,
    longitude        DECIMAL(9,6) NOT NULL,
    conditions       VARCHAR(255) NOT NULL,
    severity         VARCHAR(10) NOT NULL CHECK (severity IN ('Low','Moderate','High')),
    description      VARCHAR(500) NULL,
    status           VARCHAR(10) NOT NULL DEFAULT 'Pending'
                     CHECK (status IN ('Pending','Verified','Rejected')),
    master_report_id INT NULL FOREIGN KEY REFERENCES Reports(id),
    verified_by      INT NULL FOREIGN KEY REFERENCES Users(id),
    created_at       DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO