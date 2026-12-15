$docx = 'C:\Users\endsk\node-lab1\Отчет_ЛР8_Гаркович.docx'
$pdf = 'C:\Users\endsk\AppData\Local\Temp\kilo\qa_lab8.pdf'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try { $doc = $word.Documents.Open($docx); $doc.ExportAsFixedFormat($pdf, 17); $doc.Close($false) } catch { Write-Output $_ } finally { $word.Quit() }
