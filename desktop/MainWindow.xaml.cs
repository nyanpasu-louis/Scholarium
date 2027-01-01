using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Windows.ApplicationModel.DataTransfer;
using Windows.Storage.Pickers;

namespace Scholarium;

public sealed class LogEntry(string message) { public string Message { get; } = message; }
public sealed record Result(string Content, string Email, string Label, Brush Color);

public sealed partial class MainWindow : Window
{
    private readonly Engine engine = new();
    private string[][] rows = [];
    private string filename = "teachers.xlsx";

    public MainWindow()
    {
        InitializeComponent();
        ExtendsContentIntoTitleBar = true;
        SetTitleBar(DragArea);
        Closed += (_, _) => engine.Stop();
        Viewport.SizeChanged += (_, _) => Layout();
        ConfigForm.SizeChanged += (_, _) => Layout();

        Root.ActualThemeChanged += (_, _) => RefreshRows();
    }

    private void Layout()
    {
        double w = Viewport.ActualWidth, h = Viewport.ActualHeight - 20;
        bool wide = w > 1012, narrow = w <= 682;
        foreach (var header in ColumnHeaders.Children.OfType<StackPanel>())
            header.Orientation = narrow ? Orientation.Vertical : Orientation.Horizontal;
        Workspace.ColumnDefinitions[0].Width = wide ? new GridLength(338) : new GridLength(1, GridUnitType.Star);
        Workspace.ColumnDefinitions[1].Width = narrow ? new GridLength(0) : new GridLength(1, GridUnitType.Star);
        Grid.SetRow(Logs, wide || narrow ? 1 : 0);
        Grid.SetColumn(Logs, wide || narrow ? 0 : 1);
        Logs.Margin = wide || narrow ? new Thickness(0,16,0,0) : new Thickness(16,0,0,0);
        Logs.Height = wide ? Math.Max(230, h - ConfigForm.ActualHeight - 34 - 16) : narrow ? 230 : Math.Max(230, ConfigForm.ActualHeight + 34);
        Grid.SetRow(Results, wide ? 0 : narrow ? 2 : 1);
        Grid.SetRowSpan(Results, wide ? 2 : 1);
        Grid.SetColumn(Results, wide ? 1 : 0);
        Grid.SetColumnSpan(Results, wide ? 1 : 2);
        Results.Margin = wide ? new Thickness(16,0,0,0) : new Thickness(0,16,0,0);
        Results.Height = wide ? Math.Max(h, ConfigForm.ActualHeight + 34 + 246) : rows.Length > 0 ? 560 : 318;
    }

    private Brush Tone(string kind) => (Brush)Application.Current.Resources["SystemFillColor" + kind + "Brush"];

    private void RefreshRows()
    {
        Rows.ItemsSource = rows.Select(r => new Result(r[0], r[1], r[2] == "" ? "有内容" : r[2],
            Tone(r[2] switch { "" => "Success", "主页无内容" => "Caution", _ => "Critical" }))).ToArray();
    }

    private bool scrollPending;
    private void Log(string line)
    {
        LogHint.Visibility = Visibility.Collapsed;
        Lines.Items.Add(new LogEntry(line));
        if (!scrollPending)
        {
            scrollPending = true;
            DispatcherQueue.TryEnqueue(Microsoft.UI.Dispatching.DispatcherQueuePriority.Low, () =>
            {
                scrollPending = false;
                if (Lines.Items.Count > 0) Lines.ScrollIntoView(Lines.Items[Lines.Items.Count - 1]);
            });
        }
    }

    private async Task Alert(string message)
    {
        await new ContentDialog { XamlRoot = Root.XamlRoot, RequestedTheme = Root.RequestedTheme,
            Content = message, CloseButtonText = "确定" }.ShowAsync();
    }

    private static double Value(NumberBox box, double fallback) =>
        double.IsFinite(box.Value) ? box.Value : fallback;

    private async void Run(object sender, RoutedEventArgs args)
    {
        if (string.IsNullOrWhiteSpace(Urls.Text))
        {
            await Alert("请输入至少一个 URL");
            Urls.Focus(FocusState.Programmatic);
            return;
        }
        Start.IsEnabled = Export.IsEnabled = false;
        rows = [];
        Table.Visibility = Stats.Visibility = Visibility.Collapsed;
        Summary.Text = "";
        Empty.Visibility = Visibility.Visible;
        Empty.Text = "正在采集…";
        Status.Text = "运行中";
        Lines.Items.Clear();
        Log("正在启动采集任务…");
        Layout();
        try
        {
            Dot.Fill = Tone("Caution");
            filename = Path.GetFileName(Filename.Text.Trim());
            if (filename == "") filename = "teachers.xlsx";
            rows = await engine.Execute(new {
                urls_text = Urls.Text, timeout = (int)Value(Timeout, 5), retries = (int)Value(Retries, 3),
                delay_min = Value(DelayMin, 0.1), delay_max = Value(DelayMax, 0.5),
                min_content_len = (int)Value(MinLength, 30), output_filename = filename
            }, Log);
            RefreshRows();
            Total.Text = $"总计  {rows.Length}";
            Good.Text = $"有内容  {rows.Count(r => r[2] == "")}";
            Missing.Text = $"无内容  {rows.Count(r => r[2] == "主页无内容")}";
            Invalid.Text = $"无效  {rows.Count(r => r[2] == "链接无效")}";
            Summary.Text = $"共 {rows.Length} 条";
            Stats.Visibility = Visibility.Visible;
            Empty.Text = "本次采集无结果";
            if (rows.Length > 0)
            {
                Empty.Visibility = Visibility.Collapsed;
                Table.Visibility = Visibility.Visible;
                Export.IsEnabled = true;
            }
            Layout();
            Status.Text = "完成";
            Dot.Fill = Tone("Success");
        }
        catch (Exception e)
        {
            Log(e.Message);
            Status.Text = "已停止";
            Dot.Fill = new SolidColorBrush(Microsoft.UI.Colors.IndianRed);
            Empty.Text = "采集中断，请查看运行日志";
        }
        finally { Start.IsEnabled = true; }
    }

    private async void Copy(object sender, RoutedEventArgs args)
    {
        var button = (Button)sender;
        int index = int.Parse((string)button.Tag);
        static string Escape(string s) => s.IndexOfAny(['\n', '\r', '"', ',']) < 0
            ? s : "\"" + s.Replace("\"", "\"\"") + "\"";
        try
        {
            var data = new DataPackage();
            data.SetText(string.Join("\n", rows.Select(r => Escape(r[index]))));
            Clipboard.SetContent(data);
            Clipboard.Flush();
            button.Content = "已复制";
        }
        catch { button.Content = "复制失败"; }
        button.IsEnabled = false;
        await Task.Delay(1500);
        button.Content = "复制";
        button.IsEnabled = true;
    }

    private async void Save(object sender, RoutedEventArgs args)
    {
        Export.IsEnabled = Start.IsEnabled = false;
        var temp = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".xlsx");
        try
        {
            var picker = new FileSavePicker();
            WinRT.Interop.InitializeWithWindow.Initialize(picker, WinRT.Interop.WindowNative.GetWindowHandle(this));
            picker.FileTypeChoices.Add("Excel", new[] { ".xlsx" });
            picker.SuggestedFileName = filename.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase)
                ? filename[..^5] : filename;
            var file = await picker.PickSaveFileAsync();
            if (file == null) return;
            await engine.Execute(new { rows, path = temp }, Log);
            File.Copy(temp, file.Path, true);
        }
        catch (Exception e) { await Alert("导出失败：" + e.Message); }
        finally
        {
            Export.IsEnabled = Start.IsEnabled = true;
            try { File.Delete(temp); } catch (IOException) { }
        }
    }
}
