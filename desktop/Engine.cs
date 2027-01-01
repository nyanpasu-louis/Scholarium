using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Scholarium;

internal sealed class Engine
{
    private Process? active;

    public void Stop()
    {
        if (active is { HasExited: false }) active.Kill(true);
    }

    public async Task<string[][]> Execute(object request, Action<string> log)
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "engine");
        var utf8 = new UTF8Encoding(false);
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo(Path.Combine(folder, "python.exe"), "-X utf8 -B -m src.desktop_worker")
            {
                WorkingDirectory = folder, CreateNoWindow = true, UseShellExecute = false,
                RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
                StandardInputEncoding = utf8, StandardOutputEncoding = utf8, StandardErrorEncoding = utf8
            }
        };
        process.Start();
        active = process;
        try
        {
            var errors = process.StandardError.ReadToEndAsync();
            await process.StandardInput.WriteAsync(JsonSerializer.Serialize(request));
            process.StandardInput.Close();
            string[][]? result = null;
            while (await process.StandardOutput.ReadLineAsync() is string line)
            {
                using var message = JsonDocument.Parse(line);
                var data = message.RootElement;
                if (data.TryGetProperty("log", out var text)) log(text.GetString() ?? "");
                if (data.TryGetProperty("rows", out var rows)) result = rows.Deserialize<string[][]>();
                if (data.TryGetProperty("saved", out _)) result = [];
            }
            await process.WaitForExitAsync();
            var error = (await errors).Trim();
            if (process.ExitCode != 0 || result == null)
                throw new IOException(error.Length > 0 ? error : "采集引擎意外退出");
            return result;
        }
        finally
        {
            Stop();
            active = null;
        }
    }
}
