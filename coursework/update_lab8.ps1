$docx = 'C:\Users\endsk\node-lab1\Отчет_ЛР8_Гаркович.docx'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($docx)
    $doc.Fields.Update() | Out-Null
    if ($doc.TablesOfContents.Count -gt 0) { $doc.TablesOfContents.Item(1).Update() | Out-Null }
    $doc.Fields.Update() | Out-Null
    $doc.Save()
    Write-Output "Updated. Pages: $($doc.ComputeStatistics(2)); TOCs: $($doc.TablesOfContents.Count)"
    $doc.Close($false)
} catch { Write-Output "ERR: $_" } finally { $word.Quit() }
