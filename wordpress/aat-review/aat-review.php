<?php
/**
 * Plugin Name:       AAT Review
 * Description:       Pin comments on any element of the site, or circle things with a red pen, and turn each comment into a ready prompt for Claude. Comments are shared with your team and with anyone who has the review link.
 * Version:           1.0.5
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * Plugin URI:        https://github.com/adigold/AAT-Tool/tree/main/wordpress
 * Author:            Dots™, built by Tzur Rupin (adapted from AAT by Adi Goldstein)
 * Author URI:        https://www.linkedin.com/in/tzrupin/
 * License:           MIT
 * Text Domain:       aat-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'AAT_REVIEW_VERSION', '1.0.5' );

final class AAT_Review {
	const OPT       = 'aat_review_settings';
	const COUNTER   = 'aat_review_counter';
	const NOTE      = 'aat_note';
	const SHOT      = 'aat_shot';
	const NS        = 'aat-review/v1';
	const CAP_TEAM  = 'edit_others_posts'; // Editors and admins.
	const MAX_SHOT  = 2097152;             // 2 MB per screenshot.
	const MAX_NOTES = 2000;                // Notes kept in total.
	const RATE      = 60;                  // Notes per hour per address, for review-link guests.

	public static function init() {
		add_action( 'init', array( __CLASS__, 'register_types' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
		add_action( 'admin_menu', array( __CLASS__, 'menu' ), 9 ); // Before the Notes list is added under it.
		add_action( 'admin_post_aat_review_save', array( __CLASS__, 'save_settings' ) );
		add_action( 'admin_post_aat_review_new_link', array( __CLASS__, 'new_link' ) );
		add_action( 'before_delete_post', array( __CLASS__, 'delete_shots' ) );
		add_filter( 'manage_' . self::NOTE . '_posts_columns', array( __CLASS__, 'columns' ) );
		add_action( 'manage_' . self::NOTE . '_posts_custom_column', array( __CLASS__, 'column' ), 10, 2 );
		add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), array( __CLASS__, 'action_links' ) );
	}

	/* ---------- settings ---------- */

	public static function settings() {
		$s = get_option( self::OPT, array() );
		if ( ! is_array( $s ) ) {
			$s = array();
		}
		$s += array( 'token' => '', 'link_on' => true, 'team_on' => true );
		if ( '' === $s['token'] ) {
			$s['token'] = self::new_token();
			update_option( self::OPT, $s, false );
		}
		return $s;
	}

	private static function new_token() {
		return wp_generate_password( 24, false, false );
	}

	public static function activate() {
		self::settings();
	}

	public static function review_url() {
		return add_query_arg( 'aat-review', self::settings()['token'], home_url( '/' ) );
	}

	/* ---------- storage ---------- */

	public static function register_types() {
		register_post_type(
			self::NOTE,
			array(
				'labels'              => array(
					'name'          => 'AAT comments',
					'singular_name' => 'AAT comment',
					'all_items'     => 'Comments',
					'edit_item'     => 'Edit comment',
					'search_items'  => 'Search comments',
					'not_found'     => 'No comments yet.',
				),
				'public'              => false,
				'publicly_queryable'  => false,
				'exclude_from_search' => true,
				'show_ui'             => true,
				'show_in_menu'        => 'aat-review',
				'show_in_rest'        => false,
				'supports'            => array( 'title' ),
				'capability_type'     => 'post',
				'capabilities'        => array( 'create_posts' => 'do_not_allow' ),
				'map_meta_cap'        => true,
				'rewrite'             => false,
				'query_var'           => false,
			)
		);
		// Screenshots live in their own hidden post type so listing notes never loads them.
		register_post_type(
			self::SHOT,
			array(
				'public'       => false,
				'show_ui'      => false,
				'show_in_rest' => false,
				'rewrite'      => false,
				'query_var'    => false,
				'supports'     => array(),
			)
		);
	}

	public static function delete_shots( $post_id ) {
		if ( get_post_type( $post_id ) !== self::NOTE ) {
			return;
		}
		$shots = get_posts( array( 'post_type' => self::SHOT, 'post_parent' => $post_id, 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) );
		foreach ( $shots as $id ) {
			wp_delete_post( $id, true );
		}
	}

	/* ---------- access ---------- */

	/** Returns 'team', 'link' or false. */
	private static function access( WP_REST_Request $r ) {
		if ( is_user_logged_in() && current_user_can( self::CAP_TEAM ) ) {
			return 'team';
		}
		$s     = self::settings();
		$token = (string) $r->get_header( 'x_aat_token' );
		if ( $s['link_on'] && '' !== $token && hash_equals( $s['token'], $token ) ) {
			return 'link';
		}
		return false;
	}

	public static function permission( WP_REST_Request $r ) {
		return self::access( $r ) ? true : new WP_Error( 'aat_forbidden', 'This review link no longer works. Ask for a new one.', array( 'status' => 401 ) );
	}

	private static function client( WP_REST_Request $r ) {
		$c = (string) $r->get_header( 'x_aat_client' );
		return preg_match( '/^[a-z0-9]{8,40}$/', $c ) ? $c : '';
	}

	/* ---------- REST API ---------- */

	public static function routes() {
		$perm = array( __CLASS__, 'permission' );
		register_rest_route( self::NS, '/session', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_session' ), 'permission_callback' => $perm ) );
		register_rest_route(
			self::NS,
			'/notes',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_list' ), 'permission_callback' => $perm ),
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'rest_create' ), 'permission_callback' => $perm ),
			)
		);
		register_rest_route(
			self::NS,
			'/notes/(?P<id>\d+)',
			array(
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'rest_update' ), 'permission_callback' => $perm ),
				array( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'rest_delete' ), 'permission_callback' => $perm ),
			)
		);
		register_rest_route( self::NS, '/notes/(?P<id>\d+)/shot', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_shot' ), 'permission_callback' => $perm ) );
	}

	public static function rest_session( WP_REST_Request $r ) {
		$team = 'team' === self::access( $r );
		$s    = self::settings();
		return array(
			'team'      => $team,
			'name'      => $team ? wp_get_current_user()->display_name : null,
			'canDelete' => $team,
			// Editors get the review key so the tray can copy a review link for any page.
			'link'      => ( $team && $s['link_on'] ) ? $s['token'] : null,
		);
	}

	public static function rest_list( WP_REST_Request $r ) {
		$posts  = get_posts( array( 'post_type' => self::NOTE, 'post_status' => 'publish', 'numberposts' => 500, 'orderby' => 'date', 'order' => 'DESC', 'no_found_rows' => true ) );
		$client = self::client( $r );
		return array_map(
			function ( $p ) use ( $client ) {
				return AAT_Review::note_out( $p, $client );
			},
			array_reverse( $posts )
		);
	}

	public static function note_out( WP_Post $p, $client = '' ) {
		$d     = json_decode( (string) get_post_meta( $p->ID, '_aat_data', true ), true );
		$d     = is_array( $d ) ? $d : array();
		$owner = (string) get_post_meta( $p->ID, '_aat_client', true );
		return array(
			'id'        => $p->ID,
			'n'         => (int) get_post_meta( $p->ID, '_aat_n', true ),
			'kind'      => isset( $d['kind'] ) ? $d['kind'] : 'pin',
			'url'       => isset( $d['url'] ) ? $d['url'] : '',
			'path'      => isset( $d['path'] ) ? $d['path'] : '/',
			'title'     => isset( $d['title'] ) ? $d['title'] : '',
			'viewport'  => isset( $d['viewport'] ) ? $d['viewport'] : '',
			'elements'  => isset( $d['elements'] ) ? $d['elements'] : array(),
			'section'   => isset( $d['section'] ) ? $d['section'] : null,
			'anchor'    => isset( $d['anchor'] ) ? $d['anchor'] : null,
			'comment'   => (string) get_post_meta( $p->ID, '_aat_comment', true ),
			'author'    => (string) get_post_meta( $p->ID, '_aat_author', true ),
			'team'      => (bool) get_post_meta( $p->ID, '_aat_team', true ),
			'resolved'  => (bool) get_post_meta( $p->ID, '_aat_resolved', true ),
			'hasShot'   => (bool) get_post_meta( $p->ID, '_aat_has_shot', true ),
			'mine'      => '' !== $client && '' !== $owner && hash_equals( $owner, $client ),
			'createdAt' => (int) get_post_time( 'U', true, $p ) * 1000,
		);
	}

	private static function str( $v, $max ) {
		$v = is_scalar( $v ) ? (string) $v : '';
		$v = wp_check_invalid_utf8( $v );
		$v = preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $v );
		return function_exists( 'mb_substr' ) ? mb_substr( $v, 0, $max ) : substr( $v, 0, $max );
	}

	private static function str_list( $v, $max_items, $max_len ) {
		if ( ! is_array( $v ) ) {
			return array();
		}
		$out = array();
		foreach ( array_slice( array_values( $v ), 0, $max_items ) as $item ) {
			$out[] = self::str( $item, $max_len );
		}
		return $out;
	}

	private static function clean_element( $e ) {
		if ( ! is_array( $e ) ) {
			return null;
		}
		return array(
			'tag'      => preg_replace( '/[^a-z0-9-]/', '', strtolower( self::str( isset( $e['tag'] ) ? $e['tag'] : '', 40 ) ) ),
			'text'     => self::str( isset( $e['text'] ) ? $e['text'] : '', 200 ),
			'selector' => self::str( isset( $e['selector'] ) ? $e['selector'] : '', 1000 ),
			'attrs'    => self::str_list( isset( $e['attrs'] ) ? $e['attrs'] : array(), 12, 200 ),
			'classes'  => self::str( isset( $e['classes'] ) ? $e['classes'] : '', 400 ),
			'box'      => self::str( isset( $e['box'] ) ? $e['box'] : '', 120 ),
			'style'    => self::str_list( isset( $e['style'] ) ? $e['style'] : array(), 16, 200 ),
		);
	}

	private static function err( $code, $msg, $status = 400 ) {
		return new WP_Error( $code, $msg, array( 'status' => $status ) );
	}

	public static function rest_create( WP_REST_Request $r ) {
		$who = self::access( $r );
		$b   = $r->get_json_params();
		if ( ! is_array( $b ) ) {
			return self::err( 'aat_bad', 'The comment could not be read.' );
		}

		$comment = trim( self::str( isset( $b['comment'] ) ? $b['comment'] : '', 4000 ) );
		if ( '' === $comment ) {
			return self::err( 'aat_bad', 'Write a comment first.' );
		}

		$url  = esc_url_raw( self::str( isset( $b['url'] ) ? $b['url'] : '', 2000 ) );
		$host = wp_parse_url( $url, PHP_URL_HOST );
		if ( ! $url || strtolower( (string) $host ) !== strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) ) {
			return self::err( 'aat_bad', 'Comments can only be added to pages of this site.' );
		}
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );

		$elements = array();
		foreach ( array_slice( is_array( isset( $b['elements'] ) ? $b['elements'] : null ) ? $b['elements'] : array(), 0, 12 ) as $e ) {
			$clean = self::clean_element( $e );
			if ( $clean ) {
				$elements[] = $clean;
			}
		}
		if ( ! $elements ) {
			return self::err( 'aat_bad', 'The comment is missing the marked element.' );
		}

		$anchor = isset( $b['anchor'] ) && is_array( $b['anchor'] ) ? $b['anchor'] : array();
		$clamp  = function ( $v ) {
			return max( -1, min( 2, is_numeric( $v ) ? (float) $v : 0.5 ) );
		};

		if ( 'link' === $who ) {
			$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown';
			$key = 'aat_rl_' . md5( $ip );
			$hit = (int) get_transient( $key );
			if ( $hit >= self::RATE ) {
				return self::err( 'aat_slow', 'Too many comments in a short time. Try again in an hour.', 429 );
			}
			set_transient( $key, $hit + 1, HOUR_IN_SECONDS );
		}

		$count = wp_count_posts( self::NOTE );
		if ( isset( $count->publish ) && (int) $count->publish >= self::MAX_NOTES ) {
			return self::err( 'aat_full', 'The comments list is full. Delete old comments in WordPress first.', 409 );
		}

		$team   = 'team' === $who;
		$author = $team ? wp_get_current_user()->display_name : trim( sanitize_text_field( self::str( isset( $b['author'] ) ? $b['author'] : '', 60 ) ) );
		if ( '' === $author ) {
			$author = 'Guest';
		}

		$data = array(
			'kind'     => ( isset( $b['kind'] ) && 'pen' === $b['kind'] ) ? 'pen' : 'pin',
			'url'      => $url,
			'path'     => '' === $path ? '/' : $path,
			'title'    => self::str( isset( $b['title'] ) ? $b['title'] : '', 300 ),
			'viewport' => preg_replace( '/[^0-9x]/', '', self::str( isset( $b['viewport'] ) ? $b['viewport'] : '', 20 ) ),
			'elements' => $elements,
			'section'  => isset( $b['section'] ) ? self::clean_element( $b['section'] ) : null,
			'anchor'   => array(
				'selector' => self::str( isset( $anchor['selector'] ) ? $anchor['selector'] : '', 1000 ),
				'rx'       => $clamp( isset( $anchor['rx'] ) ? $anchor['rx'] : 0.5 ),
				'ry'       => $clamp( isset( $anchor['ry'] ) ? $anchor['ry'] : 0.5 ),
			),
		);

		$title = sanitize_text_field( function_exists( 'mb_substr' ) ? mb_substr( $comment, 0, 120 ) : substr( $comment, 0, 120 ) );
		$id    = wp_insert_post(
			array(
				'post_type'   => self::NOTE,
				'post_status' => 'publish',
				'post_title'  => '' === $title ? 'Comment' : $title,
				'post_author' => $team ? get_current_user_id() : 0,
			),
			true
		);
		if ( is_wp_error( $id ) ) {
			return self::err( 'aat_save', 'The comment could not be saved.', 500 );
		}

		$n = (int) get_option( self::COUNTER, 0 ) + 1;
		update_option( self::COUNTER, $n, false );

		// update_post_meta() unslashes its value, so slash it first to keep backslashes in the JSON.
		update_post_meta( $id, '_aat_n', $n );
		update_post_meta( $id, '_aat_data', wp_slash( wp_json_encode( $data ) ) );
		update_post_meta( $id, '_aat_comment', wp_slash( $comment ) );
		update_post_meta( $id, '_aat_author', wp_slash( $author ) );
		update_post_meta( $id, '_aat_team', $team ? 1 : 0 );
		update_post_meta( $id, '_aat_resolved', 0 );
		update_post_meta( $id, '_aat_path', wp_slash( $data['path'] ) );
		$client = self::client( $r );
		if ( $client ) {
			update_post_meta( $id, '_aat_client', $client );
		}

		$shot = isset( $b['shot'] ) && is_string( $b['shot'] ) ? $b['shot'] : '';
		if ( 0 === strpos( $shot, 'data:image/png;base64,' ) ) {
			$bin = base64_decode( substr( $shot, 22 ), true );
			if ( false !== $bin && strlen( $bin ) <= self::MAX_SHOT && 0 === strpos( $bin, "\x89PNG\r\n\x1a\n" ) ) {
				$sid = wp_insert_post(
					array(
						'post_type'    => self::SHOT,
						'post_status'  => 'publish',
						'post_parent'  => $id,
						'post_title'   => 'Screenshot for comment ' . $n,
						'post_content' => base64_encode( $bin ),
					),
					true
				);
				if ( ! is_wp_error( $sid ) ) {
					update_post_meta( $id, '_aat_has_shot', 1 );
				}
			}
		}

		return self::note_out( get_post( $id ), $client );
	}

	private static function find_note( WP_REST_Request $r ) {
		$p = get_post( (int) $r['id'] );
		return ( $p && self::NOTE === $p->post_type && 'publish' === $p->post_status ) ? $p : null;
	}

	public static function rest_update( WP_REST_Request $r ) {
		$p = self::find_note( $r );
		if ( ! $p ) {
			return self::err( 'aat_missing', 'That comment was deleted.', 404 );
		}
		$b = $r->get_json_params();
		if ( is_array( $b ) && array_key_exists( 'resolved', $b ) ) {
			update_post_meta( $p->ID, '_aat_resolved', $b['resolved'] ? 1 : 0 );
		}
		return self::note_out( $p, self::client( $r ) );
	}

	public static function rest_delete( WP_REST_Request $r ) {
		$p = self::find_note( $r );
		if ( ! $p ) {
			return self::err( 'aat_missing', 'That comment was already deleted.', 404 );
		}
		$owner  = (string) get_post_meta( $p->ID, '_aat_client', true );
		$client = self::client( $r );
		$mine   = '' !== $client && '' !== $owner && hash_equals( $owner, $client );
		if ( 'team' !== self::access( $r ) && ! $mine ) {
			return self::err( 'aat_forbidden', 'Only the person who wrote this comment or a site editor can delete it.', 403 );
		}
		wp_delete_post( $p->ID, true );
		return array( 'deleted' => true );
	}

	public static function rest_shot( WP_REST_Request $r ) {
		$p = self::find_note( $r );
		if ( ! $p ) {
			return self::err( 'aat_missing', 'That comment was deleted.', 404 );
		}
		$shots = get_posts( array( 'post_type' => self::SHOT, 'post_parent' => $p->ID, 'post_status' => 'publish', 'numberposts' => 1 ) );
		if ( ! $shots ) {
			return self::err( 'aat_missing', 'This comment has no screenshot.', 404 );
		}
		return array( 'data' => 'data:image/png;base64,' . $shots[0]->post_content );
	}

	/* ---------- front end ---------- */

	public static function enqueue() {
		if ( is_admin() ) {
			return;
		}
		$s    = self::settings();
		$team = $s['team_on'] && is_user_logged_in() && current_user_can( self::CAP_TEAM );
		if ( ! $team && ! $s['link_on'] ) {
			return;
		}
		$base = plugins_url( 'assets/', __FILE__ );
		wp_enqueue_script( 'aat-review-loader', $base . 'loader.js', array(), AAT_REVIEW_VERSION, array( 'in_footer' => true, 'strategy' => 'defer' ) );
		$cfg = array(
			'rest'    => esc_url_raw( rest_url( self::NS . '/' ) ),
			'app'     => $base . 'aat.js?ver=' . AAT_REVIEW_VERSION,
			'shotLib' => $base . 'modern-screenshot.js?ver=' . AAT_REVIEW_VERSION,
		);
		if ( $team ) {
			$cfg['team']  = true;
			$cfg['nonce'] = wp_create_nonce( 'wp_rest' );
		}
		wp_add_inline_script( 'aat-review-loader', 'window.AAT_REVIEW=' . wp_json_encode( $cfg ) . ';', 'before' );
	}

	/* ---------- admin ---------- */

	public static function menu() {
		add_menu_page( 'AAT Review', 'AAT Review', 'manage_options', 'aat-review', array( __CLASS__, 'settings_page' ), 'dashicons-format-chat', 81 );
		add_submenu_page( 'aat-review', 'AAT Review settings', 'Settings', 'manage_options', 'aat-review', array( __CLASS__, 'settings_page' ) );
	}

	public static function action_links( $links ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'admin.php?page=aat-review' ) ) . '">Settings</a>' );
		return $links;
	}

	public static function settings_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$s     = self::settings();
		$count = wp_count_posts( self::NOTE );
		$total = isset( $count->publish ) ? (int) $count->publish : 0;
		$msg   = isset( $_GET['aat'] ) ? sanitize_key( wp_unslash( $_GET['aat'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		?>
		<div class="wrap">
			<h1>AAT Review</h1>
			<?php if ( 'saved' === $msg ) : ?>
				<div class="notice notice-success is-dismissible"><p>Settings saved.</p></div>
			<?php elseif ( 'new' === $msg ) : ?>
				<div class="notice notice-success is-dismissible"><p>New review link created. The old link no longer works.</p></div>
			<?php endif; ?>

			<p>Pin comments on any element of the site, or circle things with a red pen. Each comment becomes a ready prompt for Claude. Everyone below sees the same comments.</p>

			<h2>Review link</h2>
			<p>Anyone with this link can see the comments and add their own, without a WordPress account. They type their name the first time.</p>
			<p>
				<input type="text" id="aat-review-link" class="large-text code" readonly value="<?php echo esc_attr( self::review_url() ); ?>" style="max-width:640px" onclick="this.select()">
				<button type="button" class="button" onclick="navigator.clipboard.writeText(document.getElementById('aat-review-link').value).then(()=>{this.textContent='Copied'})">Copy link</button>
			</p>
			<?php if ( ! $s['link_on'] ) : ?>
				<p><strong>The review link is turned off.</strong> Turn it on below to let people use it.</p>
			<?php endif; ?>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" onsubmit="return confirm('Create a new link? The current link stops working right away.');">
				<input type="hidden" name="action" value="aat_review_new_link">
				<?php wp_nonce_field( 'aat_review_new_link' ); ?>
				<p><button class="button">Create a new link</button> <span class="description">Use this if the link reached someone it should not have. The old link stops working.</span></p>
			</form>

			<h2>Settings</h2>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="aat_review_save">
				<?php wp_nonce_field( 'aat_review_save' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row">Review link</th>
						<td><label><input type="checkbox" name="link_on" value="1" <?php checked( $s['link_on'] ); ?>> The review link works</label>
						<p class="description">Turn off to stop all guests at once. Site editors keep the tool.</p></td>
					</tr>
					<tr>
						<th scope="row">Site editors</th>
						<td><label><input type="checkbox" name="team_on" value="1" <?php checked( $s['team_on'] ); ?>> Show the tool to logged-in editors and admins on every page</label>
						<p class="description">It shows as one small button on the right edge. Editors can delete any comment; guests only their own.</p></td>
					</tr>
				</table>
				<?php submit_button( 'Save settings' ); ?>
			</form>

			<h2>Comments</h2>
			<p><?php echo esc_html( sprintf( '%d comment%s saved.', $total, 1 === $total ? '' : 's' ) ); ?>
			<a href="<?php echo esc_url( admin_url( 'edit.php?post_type=' . self::NOTE ) ); ?>">See all comments</a> (you can delete old ones there).</p>

			<h2>Good to know</h2>
			<ul style="list-style:disc;padding-left:20px">
				<li>Visitors without the link see nothing. Every page loads a tiny script (about 1 KB) that checks for the link; the tool itself loads only for people who have it.</li>
				<li>Screenshots are stored in the database, not in the Media Library, and are only shown to people with the link or an editor login.</li>
				<li>Names typed by guests are not verified. Editors show with their WordPress name.</li>
			</ul>

			<p class="description">AAT Review by <a href="https://dotstech.com" target="_blank" rel="noopener">Dots™</a>, built by <a href="https://www.linkedin.com/in/tzrupin/" target="_blank" rel="noopener">Tzur Rupin</a>. Based on <a href="https://github.com/adigold/AAT-Tool" target="_blank" rel="noopener">AAT</a> by Adi Goldstein.</p>
		</div>
		<?php
	}

	public static function save_settings() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( 'Not allowed.' );
		}
		check_admin_referer( 'aat_review_save' );
		$s            = self::settings();
		$s['link_on'] = ! empty( $_POST['link_on'] );
		$s['team_on'] = ! empty( $_POST['team_on'] );
		update_option( self::OPT, $s, false );
		wp_safe_redirect( admin_url( 'admin.php?page=aat-review&aat=saved' ) );
		exit;
	}

	public static function new_link() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( 'Not allowed.' );
		}
		check_admin_referer( 'aat_review_new_link' );
		$s          = self::settings();
		$s['token'] = self::new_token();
		update_option( self::OPT, $s, false );
		wp_safe_redirect( admin_url( 'admin.php?page=aat-review&aat=new' ) );
		exit;
	}

	public static function columns( $cols ) {
		return array(
			'cb'         => isset( $cols['cb'] ) ? $cols['cb'] : '',
			'title'      => 'Comment',
			'aat_page'   => 'Page',
			'aat_author' => 'By',
			'aat_status' => 'Status',
			'date'       => 'Date',
		);
	}

	public static function column( $col, $post_id ) {
		if ( 'aat_page' === $col ) {
			$path = (string) get_post_meta( $post_id, '_aat_path', true );
			echo '<a href="' . esc_url( home_url( $path ) ) . '" target="_blank" rel="noopener">' . esc_html( $path ) . '</a>';
		} elseif ( 'aat_author' === $col ) {
			echo esc_html( (string) get_post_meta( $post_id, '_aat_author', true ) );
			if ( ! get_post_meta( $post_id, '_aat_team', true ) ) {
				echo ' <span class="description">(guest)</span>';
			}
		} elseif ( 'aat_status' === $col ) {
			echo get_post_meta( $post_id, '_aat_resolved', true ) ? 'Resolved' : '<strong>Open</strong>';
		}
	}
}

AAT_Review::init();
register_activation_hook( __FILE__, array( 'AAT_Review', 'activate' ) );
