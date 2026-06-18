import os


def is_image_file(filepath):
    if os.path.isfile(filepath):
        valid_extensions = ['.png', '.jpg', '.jpeg', '.bmp', '.gif']
        return os.path.splitext(filepath)[1].lower() in valid_extensions
    return False
