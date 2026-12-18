package com.musibox.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.musibox.app.ui.components.LocalAppContainer
import com.musibox.app.ui.components.LocalSnackbar
import com.musibox.app.ui.account.LoginContent
import com.musibox.app.ui.components.SpaceBackdrop
import com.musibox.app.ui.browser.BrowserScreen
import com.musibox.app.ui.browser.BrowserSetupScreen
import com.musibox.app.ui.themes.WallpaperPreviewScreen
import com.musibox.app.ui.themes.WallpaperStoreScreen
import com.musibox.app.ui.history.HistoryScreen
import com.musibox.app.ui.library.LibraryScreen
import com.musibox.app.ui.library.PlaylistScreen
import com.musibox.app.ui.library.SearchScreen
import com.musibox.app.ui.library.SongListScreen
import com.musibox.app.ui.navigation.BottomFadeBlur
import com.musibox.app.ui.navigation.FloatingBar
import com.musibox.app.ui.navigation.FloatingNavBar
import com.musibox.app.ui.navigation.LocalBottomBarSpace
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import dev.chrisbanes.haze.hazeSource
import dev.chrisbanes.haze.rememberHazeState
import com.musibox.app.ui.main.MainScreen
import com.musibox.app.ui.main.MainTabs
import androidx.compose.foundation.pager.rememberPagerState
import com.musibox.app.ui.navigation.Routes
import com.musibox.app.ui.navigation.navigateTopLevel
import com.musibox.app.ui.onboarding.OnboardingScreen
import com.musibox.app.ui.player.MiniPlayer
import com.musibox.app.ui.player.PlayerScreen
import com.musibox.app.ui.player.QueueScreen
import com.musibox.app.ui.settings.AccountScreen
import com.musibox.app.ui.settings.SettingsScreen
import com.musibox.app.ui.settings.StorageScreen
import com.musibox.app.ui.settings.SyncResolutionHost
import com.musibox.app.ui.vault.VaultBackupScreen
import com.musibox.app.ui.vault.VaultChangePinScreen
import com.musibox.app.ui.vault.VaultPlayerScreen
import com.musibox.app.ui.vault.VaultSettingsScreen
import com.musibox.app.ui.vault.VaultRecoverScreen
import com.musibox.app.ui.vault.VaultViewerScreen
import kotlinx.coroutines.flow.Flow

@Composable
fun MusiBoxRoot(startOnboarding: Boolean, navRequests: Flow<String>) {
    val container = LocalAppContainer.current
    val navController = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val playerState by container.player.state.collectAsStateWithLifecycle()
    // Na primeira música, se o celular ainda puder fechar o app pela bateria, avisa uma vez como liberar
    val rootContext = androidx.compose.ui.platform.LocalContext.current
    var bgTip by remember { mutableStateOf(false) }
    LaunchedEffect(playerState.isPlaying) {
        if (playerState.isPlaying && com.musibox.app.ui.settings.BackgroundPlay.shouldShowTip(rootContext)) {
            kotlinx.coroutines.delay(4_000)
            com.musibox.app.ui.settings.BackgroundPlay.markTipShown(rootContext)
            bgTip = true
        }
    }
    if (bgTip) com.musibox.app.ui.settings.BackgroundPlayDialog { bgTip = false }
    val backStack by navController.currentBackStackEntryAsState()
    val route = backStack?.destination?.route

    val showBottom = route == Routes.MAIN
    val pagerState = rememberPagerState { MainTabs.COUNT }
    val rootScope = rememberCoroutineScope()
    val hideMiniOn = setOf(
        Routes.PRO, Routes.PICK_SONGS, Routes.PLAYER, Routes.QUEUE, Routes.ONBOARDING, Routes.VAULT_PLAYER, Routes.VAULT_VIEWER,
        Routes.BROWSER, Routes.LOGIN, Routes.BROWSER_SETUP, Routes.WALLPAPER,
    )
    val fullScreen = route == Routes.PLAYER || route == Routes.VAULT_PLAYER || route == Routes.ONBOARDING ||
        route == Routes.BROWSER_SETUP || route == Routes.WALLPAPER || route == Routes.BROWSER
    val showMini = playerState.current != null && route != null && route !in hideMiniOn

    // Quem ainda não entrou na conta (e não escolheu "Continuar sem conta") vê a tela de entrada uma vez.
    LaunchedEffect(Unit) {
        if (!startOnboarding && container.auth.isConfigured && container.auth.currentUser == null) {
            val s = container.settings.snapshot()
            if (!s.loginSkipped) navController.navigate(Routes.LOGIN) { launchSingleTop = true }
        }
    }

    LaunchedEffect(navRequests) {
        navRequests.collect { target ->
            if (navController.currentDestination?.route == Routes.ONBOARDING) return@collect
            if (target == Routes.VAULT) {
                // Cofre agora é uma tela própria, aberta por cima das abas
                if (navController.currentDestination?.route != Routes.VAULT) navController.navigate(Routes.VAULT) { launchSingleTop = true }
            } else if (target == Routes.HOME || target == Routes.BROWSER_HOME) {
                navController.navigateTopLevel(target)
            } else {
                navController.navigate(target) { launchSingleTop = true }
            }
        }
    }

    // Vidro fosco da cápsula e desfoque do rodapé: o conteúdo das telas é a "fonte" do desfoque
    val hazeState = rememberHazeState()
    val density = LocalDensity.current
    var overlayHeight by remember { mutableStateOf(0.dp) }
    val miniPlayer: @Composable () -> Unit = {
        MiniPlayer(
            state = playerState,
            onOpen = { navController.navigate(Routes.PLAYER) { launchSingleTop = true } },
            onPlayPause = { container.player.togglePlayPause() },
            onNext = { container.player.next() },
            onPrevious = { container.player.previous() },
            onClose = { container.player.clearQueue() },
        )
    }

    val onMain by androidx.compose.runtime.rememberUpdatedState(route == Routes.MAIN)

    // Barra de baixo que some ao rolar a tela para ver mais (como no C6 Bank) e volta ao rolar de volta
    var barVisible by remember { mutableStateOf(true) }
    val hideThreshold = with(density) { 18.dp.toPx() }
    val hideOnScroll = remember(hideThreshold) {
        object : androidx.compose.ui.input.nestedscroll.NestedScrollConnection {
            private var acc = 0f
            override fun onPreScroll(
                available: androidx.compose.ui.geometry.Offset,
                source: androidx.compose.ui.input.nestedscroll.NestedScrollSource,
            ): androidx.compose.ui.geometry.Offset {
                val dy = available.y
                if (dy != 0f) {
                    if ((dy < 0f) != (acc < 0f)) acc = 0f
                    acc += dy
                    if (acc < -hideThreshold) barVisible = false else if (acc > hideThreshold) barVisible = true
                }
                return androidx.compose.ui.geometry.Offset.Zero
            }
        }
    }
    // Ao trocar de aba ou de tela, a barra volta a aparecer
    LaunchedEffect(route, pagerState.currentPage) { barVisible = true }
    val barHide by androidx.compose.animation.core.animateFloatAsState(
        if (barVisible || !showBottom) 0f else 1f,
        tween(260),
        label = "barHide",
    )
    // O mini player fica só na aba Música (some no Navegador, Temas e Mais)
    val onMusicTab by remember { derivedStateOf { pagerState.currentPage == MainTabs.HOME } }

    CompositionLocalProvider(LocalSnackbar provides snackbar, LocalBottomBarSpace provides (if (showBottom) overlayHeight else 0.dp)) {
        com.musibox.app.ui.library.SongDeleteHost()
        Box(Modifier.fillMaxSize().nestedScroll(hideOnScroll)) {
        Box(Modifier.fillMaxSize().then(if (showBottom) Modifier.hazeSource(hazeState) else Modifier)) {
        // Na página do navegador, o fundo vira o papel de parede do navegador (troca durante o deslize)
        SpaceBackdrop(browserAmount = {
            // onMain é um estado: ao voltar de outra tela (ex.: escolher o tema), o fundo do navegador redesenha na hora
            if (!onMain) {
                0f
            } else {
                val off = (pagerState.currentPage - MainTabs.BROWSER) + pagerState.currentPageOffsetFraction
                1f - kotlin.math.abs(off)
            }
        })
        Scaffold(
            containerColor = androidx.compose.ui.graphics.Color.Transparent,
            // Fundo transparente (para o espaço aparecer), mas texto sempre claro e visível.
            contentColor = MaterialTheme.colorScheme.onBackground,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            snackbarHost = { SnackbarHost(snackbar, Modifier.padding(bottom = if (showBottom) overlayHeight else 0.dp)) },
            bottomBar = {
                // Nas telas principais a cápsula flutua por cima (veja abaixo); nas outras, o mini player fica no rodapé
                if (!showBottom) {
                    Column {
                        AnimatedVisibility(showMini, enter = slideInVertically { it } + fadeIn(), exit = slideOutVertically { it } + fadeOut()) {
                            miniPlayer()
                        }
                        if (!fullScreen) Spacer(Modifier.windowInsetsBottomHeight(WindowInsets.navigationBars))
                    }
                }
            },
        ) { padding ->
            NavHost(
                navController = navController,
                startDestination = if (startOnboarding) Routes.ONBOARDING else Routes.MAIN,
                modifier = Modifier.padding(padding),
                enterTransition = { fadeIn(tween(220)) },
                exitTransition = { fadeOut(tween(160)) },
                popEnterTransition = { fadeIn(tween(220)) },
                popExitTransition = { fadeOut(tween(160)) },
            ) {
                composable(Routes.ONBOARDING) {
                    OnboardingScreen(onFinished = {
                        navController.navigate(Routes.MAIN) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
                    })
                }
                composable(Routes.MAIN) { MainScreen(navController, pagerState) }
                composable(
                    Routes.LIBRARY,
                    arguments = listOf(navArgument("tab") { type = NavType.IntType; defaultValue = 0 }),
                ) { entry -> LibraryScreen(navController, entry.arguments?.getInt("tab") ?: 0) }
                composable(Routes.BROWSER_SETUP) { BrowserSetupScreen(navController) }
                composable(Routes.WALLPAPERS) { WallpaperStoreScreen(navController) }
                composable(Routes.WALLPAPER) { entry -> WallpaperPreviewScreen(navController, entry.arguments?.getString("id").orEmpty()) }
                composable(Routes.LOGIN) {
                    val scope = rememberCoroutineScope()
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).statusBarsPadding()) {
                        LoginContent(
                            onDone = { navController.popBackStack() },
                            onSkip = {
                                scope.launch { container.settings.setLoginSkipped(true) }
                                navController.popBackStack()
                            },
                        )
                    }
                }
                composable(
                    Routes.BROWSER,
                    arguments = listOf(
                        navArgument("url") { type = NavType.StringType; defaultValue = "https://www.google.com/" },
                        navArgument("private") { type = NavType.BoolType; defaultValue = false },
                    ),
                ) { entry ->
                    BrowserScreen(
                        navController,
                        entry.arguments?.getString("url") ?: "https://www.google.com/",
                        private = entry.arguments?.getBoolean("private") ?: false,
                    )
                }
                composable(
                    Routes.PLAYER,
                    enterTransition = { slideInVertically(tween(300)) { it } },
                    exitTransition = { ExitTransition.None },
                    popEnterTransition = { EnterTransition.None },
                    popExitTransition = { slideOutVertically(tween(260)) { it } },
                ) { PlayerScreen(navController) }
                composable(Routes.QUEUE) { QueueScreen(navController) }
                composable(Routes.SEARCH) { SearchScreen(navController) }
                composable(Routes.SETTINGS) { SettingsScreen(navController) }
                composable(Routes.ACCOUNT) { AccountScreen(navController) }
                composable(Routes.STORAGE) { StorageScreen(navController) }
                composable(
                    Routes.HISTORY,
                    arguments = listOf(navArgument("tab") { type = NavType.IntType; defaultValue = 0 }),
                ) { entry -> HistoryScreen(navController, entry.arguments?.getInt("tab") ?: 0) }
                composable(Routes.SONGS) { entry ->
                    SongListScreen(
                        navController,
                        entry.arguments?.getString("type").orEmpty(),
                        entry.arguments?.getString("value").orEmpty(),
                    )
                }
                composable(Routes.PLAYLIST) { entry -> PlaylistScreen(navController, entry.arguments?.getString("id").orEmpty()) }
                composable(Routes.PRO) { com.musibox.app.ui.pro.ProScreen(navController) }
                composable(Routes.EQUALIZER) { com.musibox.app.ui.player.EqualizerScreen(navController) }
                composable(Routes.CAR_MODE) { com.musibox.app.ui.player.CarModeScreen(navController) }
                composable(Routes.RINGTONE) { com.musibox.app.ui.player.RingtoneScreen(navController) }
                composable(Routes.PICK_SONGS) { entry ->
                    com.musibox.app.ui.library.SongPickerScreen(navController, entry.arguments?.getString("id").orEmpty())
                }
                composable(Routes.VAULT) {
                    Box(Modifier.fillMaxSize().statusBarsPadding()) {
                        com.musibox.app.ui.vault.VaultScreen(navController, onBack = { navController.popBackStack() })
                    }
                }
                composable(Routes.VAULT_SETTINGS) { VaultSettingsScreen(navController) }
                composable(Routes.VAULT_VIEWER) { entry -> VaultViewerScreen(navController, entry.arguments?.getString("id").orEmpty()) }
                composable(Routes.VAULT_PLAYER) { entry -> VaultPlayerScreen(navController, entry.arguments?.getString("id").orEmpty()) }
                composable(Routes.VAULT_BACKUP) { VaultBackupScreen(navController) }
                composable(Routes.VAULT_CHANGE_PIN) { VaultChangePinScreen(navController) }
                composable(Routes.VAULT_RECOVER) { VaultRecoverScreen(navController) }
            }
        }
        }

        if (showBottom) {
            // Quanto a página Música está na tela (some durante o deslize para outra aba)
            val musicAmount = {
                val off = (pagerState.currentPage - MainTabs.HOME) + pagerState.currentPageOffsetFraction
                (1f - kotlin.math.abs(off)).coerceIn(0f, 1f)
            }
            // Quanto o mini player desce quando a barra some (fica logo acima da barra de gestos)
            val miniShift = with(density) { (FloatingBar.Height + 6.dp + FloatingBar.BottomGap - 8.dp).toPx() }
            // A barra desce até sair toda da tela (com a sombra)
            val barShift = with(density) {
                (FloatingBar.Height + FloatingBar.BottomGap + 24.dp).toPx() + WindowInsets.navigationBars.getBottom(this)
            }
            val miniHere = showMini && onMusicTab
            val showBlur by remember { derivedStateOf { musicAmount() > 0.01f } }
            if (showBlur) {
                BottomFadeBlur(
                    hazeState,
                    height = overlayHeight + 34.dp,
                    alpha = musicAmount,
                    modifier = Modifier.align(Alignment.BottomCenter).graphicsLayer { translationY = barHide * miniShift },
                )
            }
            // Com o mini player aberto, o rodapé ganha um fundo na cor do tema: nada da lista aparece entre o player e a barra
            if (miniHere) {
                val tb = com.musibox.app.themes.AppTheme.themeBg
                Box(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .graphicsLayer {
                            translationY = barHide * miniShift
                            alpha = musicAmount()
                        }
                        .height(overlayHeight + 28.dp)
                        .background(
                            androidx.compose.ui.graphics.Brush.verticalGradient(
                                0f to androidx.compose.ui.graphics.Color.Transparent,
                                0.24f to tb.copy(alpha = 0.92f),
                                1f to tb.copy(alpha = 0.98f),
                            ),
                        ),
                )
            }
            Column(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .onSizeChanged { overlayHeight = with(density) { it.height.toDp() } },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                AnimatedVisibility(miniHere, enter = slideInVertically { it } + fadeIn(), exit = slideOutVertically { it } + fadeOut()) {
                    Column(
                        Modifier.graphicsLayer {
                            translationY = barHide * miniShift
                            alpha = musicAmount()
                        },
                    ) {
                        miniPlayer()
                        Spacer(Modifier.height(6.dp))
                    }
                }
                FloatingNavBar(
                    pagerState.targetPage,
                    hazeState,
                    onSelect = { page -> rootScope.launch { pagerState.animateScrollToPage(page) } },
                    modifier = Modifier.graphicsLayer { translationY = barHide * barShift },
                )
                Spacer(Modifier.navigationBarsPadding().height(FloatingBar.BottomGap))
            }
        }
        }
        SyncResolutionHost()
    }
}
