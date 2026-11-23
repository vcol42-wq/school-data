Add-Type -AssemblyName System.Drawing

$rootDir = "E:\boss\extracted_school_system"
$appxDir = Join-Path $rootDir "build\appx"
if (-not (Test-Path $appxDir)) {
    New-Item -Path $appxDir -ItemType Directory -Force | Out-Null
}

$logoPath = Join-Path $rootDir "public\logo.png"
$srcImg = [System.Drawing.Image]::FromFile($logoPath)

function Draw-Tile {
    param(
        [string]$Filename,
        [int]$Width,
        [int]$Height,
        [bool]$IsWide = $false,
        [bool]$IsLarge = $false,
        [bool]$IsSplash = $false,
        [bool]$IsBadge = $false
    )

    $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0F172A"))

    if ($IsBadge) {
        # Transparent background for BadgeLogo
        $g.Clear([System.Drawing.Color]::Transparent)
        # Draw white silhouette or scaled logo
        $pad = 2
        $lw = $Width - ($pad * 2)
        $lh = $Height - ($pad * 2)
        $g.DrawImage($srcImg, $pad, $pad, $lw, $lh)
    } elseif ($IsWide) {
        $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
        
        # Subtle gradient accent line on right edge
        $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#38BDF8"))
        $g.FillRectangle($accentBrush, $Width - 6, 0, 6, $Height)
        
        # Draw logo on left side
        $logoSize = 100
        $logoY = [int](($Height - $logoSize) / 2)
        $logoX = 24
        $g.DrawImage($srcImg, $logoX, $logoY, $logoSize, $logoSize)

        # Draw English & Arabic title text on right side
        $titleFont = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Bold)
        $arabicFont = New-Object System.Drawing.Font("Tahoma", 12, [System.Drawing.FontStyle]::Bold)
        $subFont = New-Object System.Drawing.Font("Segoe UI", 8, [System.Drawing.FontStyle]::Regular)

        $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
        $cyanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#38BDF8"))
        $grayBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#94A3B8"))

        $textX = $logoX + $logoSize + 16
        $g.DrawString("The Principal", $titleFont, $whiteBrush, $textX, 32)
        $g.DrawString([char]0x0627 + [char]0x0644 + [char]0x0625 + [char]0x062F + [char]0x0627 + [char]0x0631 + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0645 + [char]0x062F + [char]0x0631 + [char]0x0633 + [char]0x064A + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0630 + [char]0x0643 + [char]0x064A + [char]0x0629, $arabicFont, $cyanBrush, $textX, 64)
        $g.DrawString("Smart School Management System", $subFont, $grayBrush, $textX, 94)

        $titleFont.Dispose()
        $arabicFont.Dispose()
        $subFont.Dispose()
        $whiteBrush.Dispose()
        $cyanBrush.Dispose()
        $grayBrush.Dispose()
        $accentBrush.Dispose()
    } elseif ($IsLarge) {
        $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
        $logoSize = 180
        $logoX = [int](($Width - $logoSize) / 2)
        $logoY = 35
        $g.DrawImage($srcImg, $logoX, $logoY, $logoSize, $logoSize)

        $titleFont = New-Object System.Drawing.Font("Segoe UI", 18, [System.Drawing.FontStyle]::Bold)
        $arabicFont = New-Object System.Drawing.Font("Tahoma", 13, [System.Drawing.FontStyle]::Bold)
        $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
        $cyanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#38BDF8"))

        $sf = New-Object System.Drawing.StringFormat
        $sf.Alignment = [System.Drawing.StringAlignment]::Center

        $g.DrawString("The Principal", $titleFont, $whiteBrush, ($Width / 2), 226, $sf)
        $g.DrawString([char]0x0627 + [char]0x0644 + [char]0x0625 + [char]0x062F + [char]0x0627 + [char]0x0631 + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0645 + [char]0x062F + [char]0x0631 + [char]0x0633 + [char]0x064A + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0630 + [char]0x0643 + [char]0x064A + [char]0x0629, $arabicFont, $cyanBrush, ($Width / 2), 260, $sf)

        $titleFont.Dispose()
        $arabicFont.Dispose()
        $whiteBrush.Dispose()
        $cyanBrush.Dispose()
        $sf.Dispose()
    } elseif ($IsSplash) {
        $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
        $logoSize = 130
        $logoX = [int](($Width - $logoSize) / 2)
        $logoY = 45
        $g.DrawImage($srcImg, $logoX, $logoY, $logoSize, $logoSize)

        $titleFont = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold)
        $arabicFont = New-Object System.Drawing.Font("Tahoma", 14, [System.Drawing.FontStyle]::Bold)
        $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
        $cyanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#38BDF8"))

        $sf = New-Object System.Drawing.StringFormat
        $sf.Alignment = [System.Drawing.StringAlignment]::Center

        $g.DrawString("The Principal", $titleFont, $whiteBrush, ($Width / 2), 190, $sf)
        $g.DrawString([char]0x0627 + [char]0x0644 + [char]0x0625 + [char]0x062F + [char]0x0627 + [char]0x0631 + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0645 + [char]0x062F + [char]0x0631 + [char]0x0633 + [char]0x064A + [char]0x0629 + " " + [char]0x0627 + [char]0x0644 + [char]0x0630 + [char]0x0643 + [char]0x064A + [char]0x0629, $arabicFont, $cyanBrush, ($Width / 2), 232, $sf)

        $titleFont.Dispose()
        $arabicFont.Dispose()
        $whiteBrush.Dispose()
        $cyanBrush.Dispose()
        $sf.Dispose()
    } else {
        # Square icons: StoreLogo (50x50), Square44x44Logo (44x44), SmallTile (71x71), Square150x150Logo (150x150)
        $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
        $padRatio = 0.12
        $pad = [int]($Width * $padRatio)
        if ($pad -lt 2) { $pad = 2 }
        $lw = $Width - ($pad * 2)
        $lh = $Height - ($pad * 2)
        $g.DrawImage($srcImg, $pad, $pad, $lw, $lh)
    }

    $bgBrush.Dispose()
    $g.Dispose()

    $outPath = Join-Path $appxDir $Filename
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output "Created: $Filename ($Width x $Height)"
}

Draw-Tile -Filename "StoreLogo.png" -Width 50 -Height 50
Draw-Tile -Filename "Square44x44Logo.png" -Width 44 -Height 44
Draw-Tile -Filename "SmallTile.png" -Width 71 -Height 71
Draw-Tile -Filename "Square150x150Logo.png" -Width 150 -Height 150
Draw-Tile -Filename "Wide310x150Logo.png" -Width 310 -Height 150 -IsWide $true
Draw-Tile -Filename "LargeTile.png" -Width 310 -Height 310 -IsLarge $true
Draw-Tile -Filename "SplashScreen.png" -Width 620 -Height 300 -IsSplash $true
Draw-Tile -Filename "BadgeLogo.png" -Width 24 -Height 24 -IsBadge $true

$srcImg.Dispose()
