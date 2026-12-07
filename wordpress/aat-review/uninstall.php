<?php
// Runs when the plugin is deleted in WordPress: removes its settings, notes and screenshots.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}
delete_option( 'aat_review_settings' );
delete_option( 'aat_review_counter' );
foreach ( array( 'aat_note', 'aat_shot' ) as $type ) {
	$ids = get_posts( array( 'post_type' => $type, 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) );
	foreach ( $ids as $id ) {
		wp_delete_post( $id, true );
	}
}
