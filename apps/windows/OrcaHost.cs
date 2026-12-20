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
    private const int OwnerIndex = -8;
    private const long PopupStyle = 0x80000000L;
    private const long OverlappedStyle = 0x00CF0000L;
    private const uint PositionFlags = 0x0004 | 0x0010 | 0x4000;
    private const uint CloseMessage = 0x0010;

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }

    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr window, uint relation);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
    [DllImport("user32.dll")]
    private static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")]
    private static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr window, IntPtr above, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")]
    private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(IntPtr window);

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
        IntPtr panel = IntPtr.Zero;
        bool visible = true, closeRequested = false;
        bool shown = false;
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
                    case "end": RequestClose(slicer, panel); return 0;
                }
            }

            if (panel == IntPtr.Zero)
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
                    panel = main;
                    shown = true;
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
                RequestClose(slicer, panel);
                closeRequested = false;
            }

            Rect bounds;
            var origin = new Point();
            bool nextShown = visible && !IsIconic(parent);
            if (panel != IntPtr.Zero && nextShown && GetClientRect(parent, out bounds) &&
                ClientToScreen(parent, ref origin))
            {
                int menuHeight = (int)Math.Ceiling(30.0 * GetDpiForWindow(parent) / 96.0);
                int width = bounds.Right, height = bounds.Bottom - menuHeight;
                int top = origin.Y + menuHeight;
                Rect current;
                if (width > 0 && height > 0 && GetWindowRect(panel, out current) &&
                    (current.Left != origin.X || current.Top != top ||
                        current.Right - current.Left != width || current.Bottom - current.Top != height))
                {
                    SetWindowPos(panel, IntPtr.Zero, origin.X, top, width, height, PositionFlags);
                }
            }
            if (panel != IntPtr.Zero && shown != nextShown)
            {
                ShowWindowAsync(panel, nextShown ? 4 : 0);
                shown = nextShown;
            }
            Thread.Sleep(60);
        }

        if (!slicer.HasExited) RequestClose(slicer, panel);
        return panel == IntPtr.Zero ? 2 : 0;
    }

    private static bool Attach(IntPtr panel, IntPtr parent)
    {
        // Keep the native surface top-level so Orca's custom title bar and OpenGL
        // render normally. The owned window stays above the dashboard and within its client area.
        var style = GetWindowLongPtr(panel, StyleIndex);
        SetWindowLongPtr(panel, StyleIndex, new IntPtr((style.ToInt64() & ~OverlappedStyle) | PopupStyle));
        SetWindowLongPtr(panel, OwnerIndex, parent);
        if (GetWindow(panel, 4) != parent)
        {
            SetWindowLongPtr(panel, StyleIndex, style);
            return false;
        }
        SetWindowPos(panel, IntPtr.Zero, 0, 0, 0, 0,
            PositionFlags | 0x0001 | 0x0002 | 0x0020);
        return true;
    }

    private static void RequestClose(Process slicer, IntPtr embedded)
    {
        if (embedded != IntPtr.Zero) PostMessage(embedded, CloseMessage, IntPtr.Zero, IntPtr.Zero);
        else slicer.CloseMainWindow();
    }
}
