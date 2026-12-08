import gi

gi.require_version("GLib", "2.0")
gi.require_version("Gio", "2.0")
gi.require_version("Gst", "1.0")
gi.require_version("GstApp", "1.0")
gi.require_version("GstVideo", "1.0")
gi.require_version("Soup", "3.0")

from gi.repository import Gio, GLib, Gst, GstApp, GstVideo, Soup

__all__ = ["Gio", "GLib", "Gst", "GstApp", "GstVideo", "Soup"]
