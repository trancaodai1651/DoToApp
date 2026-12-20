using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class OrcaHost
{
    private const int StyleIndex = -16;
    private const long Embedded = 0x40000000L;
    private const long TopLevelStyles = 0x80CF0000L;
    private const uint PositionFlags = 0x0010 | 0x0020 | 0x4000;
    private const uint CloseMessage = 0x0010;

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetParent(IntPtr child, IntPtr parent);
    [DllImport("user32.dll")]
    private static extern IntPtr GetParent(IntPtr child);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
    [DllImport("user32.dll")]
    private static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr window, IntPtr above, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")]
    private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length == 1 && args[0] == "--smoke-window")
        {
            using (var form = new Form { Text = "Test - OrcaSlicer" })
                Application.Run(form);
            return 0;
        }

        long handle;
        if (args.Length < 3 || !long.TryParse(args[0], out handle) || handle <= 0) return 1;
        var parent = new IntPtr(handle);
        if (!IsWindow(parent)) return 1;
        SetThreadDpiAwarenessContext(new IntPtr(-4));

        string executable = args[1];
        string profile = args[2];
        bool smoke = args.Length == 4 && args[3] == "--smoke-child";
        Directory.CreateDirectory(profile);
        var start = new ProcessStartInfo
        {
            FileName = smoke ? Application.ExecutablePath : executable,
            Arguments = smoke ? "--smoke-window" : "--datadir \"" + profile + "\"",
            WorkingDirectory = Path.GetDirectoryName(smoke ? Application.ExecutablePath : executable),
            UseShellExecute = false,
            CreateNoWindow = true
        };
        using (var slicer = Process.Start(start))
        {
            if (slicer == null) return 1;
            return Run(parent, slicer);
        }
    }

    private static int Run(IntPtr parent, Process slicer)
    {
        var requests = new ConcurrentQueue<string>();
        var stdin = new Thread(() =>
        {
            string line;
            while ((line = Console.ReadLine()) != null) requests.Enqueue(line);
            requests.Enqueue("end");
        });
        stdin.IsBackground = true;
        stdin.Start();

        var timeout = Stopwatch.StartNew();
        IntPtr embedded = IntPtr.Zero;
        bool visible = true, closeRequested = false;
        int width = 0, height = 0;
        while (!slicer.HasExited && IsWindow(parent))
        {
            string action;
            while (requests.TryDequeue(out action))
            {
                switch (action)
                {
                    case "show": visible = true; break;
                    case "hide": visible = false; break;
                    case "close": closeRequested = true; break;
                    case "end": RequestClose(slicer, embedded); return 0;
                }
                if (embedded != IntPtr.Zero) ShowWindowAsync(embedded, visible ? 5 : 0);
            }

            if (embedded == IntPtr.Zero)
            {
                slicer.Refresh();
                var main = slicer.MainWindowHandle;
                if (main != IntPtr.Zero && slicer.MainWindowTitle.EndsWith("OrcaSlicer", StringComparison.OrdinalIgnoreCase))
                {
                    if (!Attach(main, parent))
                    {
                        RequestClose(slicer, main);
                        return 2;
                    }
                    embedded = main;
                    ShowWindowAsync(embedded, visible ? 5 : 0);
                    Console.WriteLine("ready");
                }
                else if (timeout.Elapsed.TotalSeconds > 60)
                {
                    RequestClose(slicer, main);
                    return 2;
                }
            }

            if (closeRequested)
            {
                RequestClose(slicer, embedded);
                closeRequested = false;
            }

            Rect bounds;
            if (embedded != IntPtr.Zero && GetClientRect(parent, out bounds) &&
                bounds.Right > 0 && bounds.Bottom > 0 && (width != bounds.Right || height != bounds.Bottom))
            {
                width = bounds.Right;
                height = bounds.Bottom;
                SetWindowPos(embedded, IntPtr.Zero, 0, 0, width, height, PositionFlags);
            }
            Thread.Sleep(60);
        }

        if (!slicer.HasExited) RequestClose(slicer, embedded);
        return embedded == IntPtr.Zero ? 2 : 0;
    }

    private static bool Attach(IntPtr child, IntPtr parent)
    {
        var style = GetWindowLongPtr(child, StyleIndex);
        SetWindowLongPtr(child, StyleIndex, new IntPtr((style.ToInt64() & ~TopLevelStyles) | Embedded));
        SetParent(child, parent);
        if (GetParent(child) == parent) return true;
        SetWindowLongPtr(child, StyleIndex, style);
        return false;
    }

    private static void RequestClose(Process slicer, IntPtr embedded)
    {
        if (embedded != IntPtr.Zero) PostMessage(embedded, CloseMessage, IntPtr.Zero, IntPtr.Zero);
        else slicer.CloseMainWindow();
    }
}
