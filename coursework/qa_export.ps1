$docx = 'C:\Users\endsk\node-lab1\Курсовая_работа_ИТиВП_Гаркович_320601.docx'
$pdf = 'C:\Users\endsk\AppData\Local\Temp\kilo\qa_coursework.pdf'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($docx)
    $doc.ExportAsFixedFormat($pdf, 17)
    Write-Output "Exported temp PDF; pages: $($doc.ComputeStatistics(2))"
    $doc.Close($false)
} catch { Write-Output "ERR: $_" } finally { $word.Quit() }
