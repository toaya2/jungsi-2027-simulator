param(
  [int]$Port = 8090,
  [string]$Root = $PSScriptRoot
)

$rootFull = [System.IO.Path]::GetFullPath($Root)
if (-not $rootFull.EndsWith("\")) { $rootFull += "\" }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Output "Serving $rootFull at http://localhost:$Port/"

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".txt"  = "text/plain; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".ico"  = "image/x-icon"
}

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $reqPath = [System.Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart("/")
    if ([string]::IsNullOrEmpty($reqPath)) { $reqPath = "index.html" }

    $candidatePath = [System.IO.Path]::GetFullPath((Join-Path $rootFull ($reqPath -replace "/", "\")))
    $isInsideRoot = $candidatePath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)

    $context.Response.Headers["X-Content-Type-Options"] = "nosniff"
    $context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    $context.Response.Headers["Referrer-Policy"] = "no-referrer"
    $context.Response.Headers["Cache-Control"] = "no-store"

    if (-not $isInsideRoot) {
      $context.Response.StatusCode = 403
      $msg = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
      $context.Response.OutputStream.Write($msg, 0, $msg.Length)
    } elseif (Test-Path -LiteralPath $candidatePath -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($candidatePath).ToLower()
      $context.Response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
      $bytes = [System.IO.File]::ReadAllBytes($candidatePath)
      $context.Response.ContentLength64 = $bytes.Length
      $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $context.Response.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $context.Response.OutputStream.Write($msg, 0, $msg.Length)
    }
    $context.Response.OutputStream.Close()
  }
} finally {
  $listener.Stop()
}
