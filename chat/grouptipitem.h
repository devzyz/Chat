#ifndef GROUPTIPITEM_H
#define GROUPTIPITEM_H

#include <QWidget>
#include "listitembase.h"

namespace Ui {
class GroupTipItem;
}

// 显示联系人列表中“新的朋友”或“联系人”的分组标题。
class GroupTipItem : public ListItemBase {
    Q_OBJECT

public:
    /** @brief 初始化对象，用于展示联系人列表的分组标题。 */
    explicit GroupTipItem(QWidget* parent = nullptr);
    /** @brief 释放本对象持有的界面或运行资源，Qt 子对象按所有权关系清理。 */
    ~GroupTipItem();
    // 返回分组标题行的建议尺寸。
    QSize sizeHint() const override;
    // 设置分组标题的显示文本。
    void setGroupTip(QString str);

private:
    Ui::GroupTipItem* ui;
    // 本组的标题
    QString _tip;
};

#endif // GROUPTIPITEM_H
