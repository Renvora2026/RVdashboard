import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

const String kPortalUrl = String.fromEnvironment(
  'PORTAL_URL',
  defaultValue: 'https://dashboard.renvoratech.com',
);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Color(0xFF0A1326),
      statusBarIconBrightness: Brightness.light,
    ),
  );
  runApp(const RenvoraPortalApp());
}

class RenvoraPortalApp extends StatelessWidget {
  const RenvoraPortalApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Renvora Tech',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0057FF)),
        useMaterial3: true,
      ),
      home: const PortalWebViewScreen(),
    );
  }
}

class PortalWebViewScreen extends StatefulWidget {
  const PortalWebViewScreen({super.key});

  @override
  State<PortalWebViewScreen> createState() => _PortalWebViewScreenState();
}

class _PortalWebViewScreenState extends State<PortalWebViewScreen> {
  late final WebViewController _controller;
  double _progress = 0;
  bool _initialLoadDone = false;
  String? _errorDescription;

  @override
  void initState() {
    super.initState();
    _initWebView();
  }

  void _initWebView() {
    const PlatformWebViewControllerCreationParams params =
        PlatformWebViewControllerCreationParams();

    final WebViewController controller =
        WebViewController.fromPlatformCreationParams(params);

    controller
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setUserAgent(
        'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 RenvoraMobileApp/1.0',
      )
      ..setBackgroundColor(const Color(0xFFF8FAFC))
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (int progress) {
            if (!mounted) return;
            setState(() {
              _progress = progress / 100.0;
            });
          },
          onPageStarted: (String url) {
            if (!mounted) return;
            setState(() {
              _errorDescription = null;
            });
          },
          onPageFinished: (String url) {
            if (!mounted) return;
            setState(() {
              _initialLoadDone = true;
              _progress = 1.0;
            });
          },
          onWebResourceError: (WebResourceError error) {
            if (!mounted || error.isForMainFrame != true) return;
            setState(() {
              _initialLoadDone = true;
              _errorDescription = error.description.isNotEmpty
                  ? error.description
                  : 'Unable to reach $kPortalUrl';
            });
          },
          onNavigationRequest: (NavigationRequest request) async {
            final uri = Uri.tryParse(request.url);
            if (uri == null) return NavigationDecision.prevent;

            final isInternal = uri.host.endsWith('renvoratech.com') ||
                uri.host.endsWith('hostingersite.com') ||
                uri.scheme == 'blob' ||
                uri.scheme == 'data';

            if (isInternal) {
              return NavigationDecision.navigate;
            }

            if (await canLaunchUrl(uri)) {
              await launchUrl(uri, mode: LaunchMode.externalApplication);
            }
            return NavigationDecision.prevent;
          },
        ),
      );

    if (controller.platform is AndroidWebViewController) {
      final androidController = controller.platform as AndroidWebViewController;
      AndroidWebViewController.enableDebugging(false);
      androidController.setMediaPlaybackRequiresUserGesture(false);
      androidController.setOnShowFileSelector(_handleAndroidFileSelector);
    }

    controller.loadRequest(Uri.parse(kPortalUrl));
    _controller = controller;
  }

  Future<List<String>> _handleAndroidFileSelector(
    FileSelectorParams params,
  ) async {
    try {
      final wantsImagesOnly = params.acceptTypes.isNotEmpty &&
          params.acceptTypes.every((type) => type.startsWith('image/'));
      final allowMultiple = params.mode == FileSelectorMode.openMultiple;

      final fileType = wantsImagesOnly ? FileType.image : FileType.any;

      if (allowMultiple) {
        final files = await FilePicker.pickFiles(type: fileType);
        return files
            .map((file) => file.path)
            .whereType<String>()
            .map((path) => Uri.file(path).toString())
            .toList();
      }

      final file = await FilePicker.pickFile(type: fileType);
      if (file?.path == null) return const [];
      return [Uri.file(file!.path!).toString()];
    } catch (_) {
      return const [];
    }
  }

  Future<void> _reloadPage() async {
    setState(() {
      _errorDescription = null;
      _progress = 0.05;
    });
    await _controller.loadRequest(Uri.parse(kPortalUrl));
  }

  Future<void> _handleBackNavigation() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
      return;
    }
    if (!mounted) return;
    final shouldExit = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Exit Renvora Tech?'),
        content: const Text('Do you want to close the app?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Stay'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Exit'),
          ),
        ],
      ),
    );
    if (shouldExit == true) {
      await SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? result) {
        if (!didPop) {
          _handleBackNavigation();
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0A1326),
        body: SafeArea(
          child: Stack(
            children: [
              if (_errorDescription == null)
                WebViewWidget(controller: _controller)
              else
                _OfflineErrorView(
                  errorText: _errorDescription!,
                  onRetry: _reloadPage,
                ),
              if (_progress > 0 && _progress < 1.0)
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  child: LinearProgressIndicator(
                    value: _progress,
                    minHeight: 3,
                    backgroundColor: Colors.transparent,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                      Color(0xFF0057FF),
                    ),
                  ),
                ),
              if (!_initialLoadDone && _errorDescription == null)
                Container(
                  color: const Color(0xFF0A1326),
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 88,
                        height: 88,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Image.asset('assets/renvora-logo.png'),
                      ),
                      const SizedBox(height: 18),
                      const Text(
                        'Renvora Tech',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Connecting to Workplace Portal...',
                        style: TextStyle(color: Colors.white70, fontSize: 13),
                      ),
                      const SizedBox(height: 22),
                      const SizedBox(
                        width: 28,
                        height: 28,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.5,
                          color: Color(0xFF00C2FF),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OfflineErrorView extends StatelessWidget {
  const _OfflineErrorView({
    required this.errorText,
    required this.onRetry,
  });

  final String errorText;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFFF8FAFC),
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 76,
            height: 76,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: Colors.black12),
            ),
            child: Image.asset('assets/renvora-logo.png'),
          ),
          const SizedBox(height: 20),
          const Text(
            'Unable to Load Portal',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.bold,
              color: Color(0xFF0F172A),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            errorText,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            label: const Text('Retry Connection'),
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFF0057FF),
              padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
            ),
          ),
        ],
      ),
    );
  }
}
