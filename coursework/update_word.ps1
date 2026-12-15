$docx = 'C:\Users\endsk\node-lab1\Курсовая_работа_ИТиВП_Гаркович_320601.docx'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($docx)
    $doc.Fields.Update() | Out-Null
    if ($doc.TablesOfContents.Count -gt 0) {
        $doc.TablesOfContents.Item(1).Update() | Out-Null
    }
    $doc.Fields.Update() | Out-Null
    $doc.Save()
    $pages = $doc.ComputeStatistics(2)
    Write-Output "Updated fields. Pages: $pages; TOCs: $($doc.TablesOfContents.Count); Sections: $($doc.Sections.Count)"
    $doc.Close($false)
} catch {
    Write-Output "WORD_ERR: $_"
} finally {
    $word.Quit()
}
